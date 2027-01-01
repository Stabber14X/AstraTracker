import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';
import {
  DOMAIN_EVENTS,
  ORBITAL_MODULE_OPTIONS,
} from '../common/constants/tokens';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';
import {
  SqliteStorageService,
  StoredObserverStation,
  StoredSatelliteRecord,
} from '../storage/sqlite-storage.service';
import {
  CelesTrakClientService,
  IssVerificationData,
} from './celestrak-client.service';
import { ConjunctionScanReport, ConjunctionService } from './conjunction.service';
import {
  CreateObserverDto,
  RegisterCustomTleDto,
  TrackedObjectFilterDto,
} from './dto/orbital-query.dto';
import {
  GroundTrackPoint,
  PredictedPass,
  SatelliteEphemeris,
  Sgp4PropagatorService,
  SolarSubpoint,
} from './sgp4-propagator.service';

export interface OrbitalModuleOptions {
  autoSyncOnBootstrap: boolean;
  defaultConjunctionThresholdKm: number;
}

@Injectable()
export class OrbitalService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(OrbitalService.name);
  private lastSyncIso: string | null = null;
  private liveCatalogSource = false;
  private latestConjunctionReport: ConjunctionScanReport | null = null;
  private issVerificationCache: {
    data: IssVerificationData | null;
    fetchedAt: number;
  } = { data: null, fetchedAt: 0 };

  constructor(
    @Inject(ORBITAL_MODULE_OPTIONS)
    private readonly options: OrbitalModuleOptions,
    private readonly storage: SqliteStorageService,
    private readonly celestrak: CelesTrakClientService,
    private readonly propagator: Sgp4PropagatorService,
    private readonly conjunction: ConjunctionService,
    private readonly eventEmitter: EventEmitter2,
    private readonly lifecycleRegistry: LifecycleRegistryService,
  ) {}

  onModuleInit(): void {
    // Ensure database immediately has satellites before external sync completes
    const existing = this.storage.getAllSatellites();
    if (existing.length === 0) {
      this.storage.upsertSatellites(this.celestrak.getCuratedFallbackTles());
    }
    this.lifecycleRegistry.recordHook(
      'OnModuleInit',
      'OrbitalService',
      `Orbital catalog ready with ${this.storage.getAllSatellites().length} cached NORAD objects`,
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    this.lifecycleRegistry.recordHook(
      'OnApplicationBootstrap',
      'OrbitalService',
      'Triggering initial live CelesTrak TLE synchronization & SSA conjunction screening',
    );
    if (this.options.autoSyncOnBootstrap && process.env.NODE_ENV !== 'test') {
      // Run non-blocking so HTTP server opens immediately
      this.syncLiveTleCatalog()
        .then(() => this.runConjunctionScan())
        .catch((err) =>
          this.logger.warn(`Initial bootstrap sync warning: ${String(err)}`),
        );
    }
  }

  async syncLiveTleCatalog(): Promise<{
    count: number;
    liveSourceUsed: boolean;
    syncedAt: string;
  }> {
    const { records, liveSourceUsed } = await this.celestrak.fetchLiveCatalog();
    this.storage.upsertSatellites(records);
    this.liveCatalogSource = liveSourceUsed;
    this.lastSyncIso = new Date().toISOString();

    this.eventEmitter.emit(DOMAIN_EVENTS.TLE_SYNCED, {
      count: records.length,
      liveSourceUsed,
      syncedAt: this.lastSyncIso,
    });

    this.logger.log(
      `Synced ${records.length} NORAD orbital objects (liveCelesTrak=${liveSourceUsed})`,
    );

    return {
      count: records.length,
      liveSourceUsed,
      syncedAt: this.lastSyncIso,
    };
  }

  getLiveSnapshot(filter?: TrackedObjectFilterDto): {
    timestamp: string;
    totalTracked: number;
    liveCatalogSource: boolean;
    lastTleSyncIso: string | null;
    solarSubpoint: SolarSubpoint;
    satellites: SatelliteEphemeris[];
  } {
    const now = new Date();
    const allRecords = this.storage.getAllSatellites();

    const filtered = allRecords.filter((rec) => {
      if (filter?.category && filter.category !== 'all') {
        if (rec.category !== filter.category) return false;
      }
      if (filter?.search && filter.search.trim().length > 0) {
        const q = filter.search.trim().toLowerCase();
        if (
          !rec.name.toLowerCase().includes(q) &&
          !String(rec.noradId).includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const observer =
      filter?.lat !== undefined && filter?.lon !== undefined
        ? {
            latitudeDeg: filter.lat,
            longitudeDeg: filter.lon,
            altitudeKm: filter.altKm ?? 0.5,
          }
        : undefined;

    const satellites = filtered
      .map((rec) => this.propagator.propagateSatellite(rec, now, observer))
      .filter((ep): ep is SatelliteEphemeris => ep !== null);

    return {
      timestamp: now.toISOString(),
      totalTracked: satellites.length,
      liveCatalogSource: this.liveCatalogSource,
      lastTleSyncIso: this.lastSyncIso,
      solarSubpoint: this.propagator.computeSolarSubpoint(now),
      satellites,
    };
  }

  async getSatelliteDetail(
    noradId: number,
    observer?: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number },
  ): Promise<{
    ephemeris: SatelliteEphemeris;
    tle: { line1: string; line2: string };
    groundTrack: GroundTrackPoint[];
    issCrossValidation?: IssVerificationData | null;
  }> {
    let record = this.storage.getSatelliteByNoradId(noradId);
    if (!record) {
      const fetched = await this.celestrak.fetchByNoradId(noradId);
      if (fetched) {
        this.storage.upsertSatellites([fetched]);
        record = fetched;
      }
    }
    if (!record) {
      throw new NotFoundException(
        `NORAD object ${noradId} was not found in local catalog or CelesTrak.`,
      );
    }

    const now = new Date();
    const ephemeris = this.propagator.propagateSatellite(record, now, observer);
    if (!ephemeris) {
      throw new NotFoundException(
        `SGP4 propagation failed for NORAD ${noradId} (decayed or malformed TLE).`,
      );
    }

    const groundTrack = this.propagator.computeGroundTrack(record, now, 30, 95, 60);

    let issCrossValidation: IssVerificationData | null | undefined;
    if (noradId === 25544) {
      if (Date.now() - this.issVerificationCache.fetchedAt > 15_000) {
        this.issVerificationCache = {
          data: await this.celestrak.fetchIssCrossVerification(),
          fetchedAt: Date.now(),
        };
      }
      issCrossValidation = this.issVerificationCache.data;
    }

    return {
      ephemeris,
      tle: { line1: record.tleLine1, line2: record.tleLine2 },
      groundTrack,
      issCrossValidation,
    };
  }

  getGroundTrack(
    noradId: number,
    pastMinutes = 30,
    futureMinutes = 95,
    stepSeconds = 60,
  ): { noradId: number; name: string; points: GroundTrackPoint[] } {
    const record = this.storage.getSatelliteByNoradId(noradId);
    if (!record) {
      throw new NotFoundException(`NORAD object ${noradId} not found.`);
    }
    return {
      noradId: record.noradId,
      name: record.name,
      points: this.propagator.computeGroundTrack(
        record,
        new Date(),
        pastMinutes,
        futureMinutes,
        stepSeconds,
      ),
    };
  }

  predictPasses(
    noradId: number,
    lat: number,
    lon: number,
    altKm = 0.5,
    hours = 24,
    minElevationDeg = 10,
  ): {
    noradId: number;
    satelliteName: string;
    observer: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number };
    hours: number;
    minElevationDeg: number;
    passes: PredictedPass[];
  } {
    const record = this.storage.getSatelliteByNoradId(noradId);
    if (!record) {
      throw new NotFoundException(`NORAD object ${noradId} not found.`);
    }
    const observer = { latitudeDeg: lat, longitudeDeg: lon, altitudeKm: altKm };
    const passes = this.propagator.predictPasses(
      record,
      observer,
      hours,
      minElevationDeg,
    );

    return {
      noradId: record.noradId,
      satelliteName: record.name,
      observer,
      hours,
      minElevationDeg,
      passes,
    };
  }

  registerCustomTle(dto: RegisterCustomTleDto): SatelliteEphemeris {
    const record: StoredSatelliteRecord = {
      noradId: dto.noradId,
      name: dto.name.trim(),
      category: dto.category ?? 'custom',
      tleLine1: dto.tleLine1.trim(),
      tleLine2: dto.tleLine2.trim(),
      source: 'user-registered-tle',
      updatedAt: new Date().toISOString(),
    };
    const ep = this.propagator.propagateSatellite(record, new Date());
    if (!ep) {
      throw new NotFoundException(
        'Provided TLE lines could not be propagated by SGP4. Verify checksum and orbital elements.',
      );
    }
    this.storage.upsertSatellites([record]);
    return ep;
  }

  runConjunctionScan(
    lookaheadMinutes = 90,
    stepSeconds = 60,
    thresholdKm = this.options.defaultConjunctionThresholdKm,
  ): ConjunctionScanReport {
    const satellites = this.storage.getAllSatellites();
    const report = this.conjunction.runScreening(
      satellites,
      lookaheadMinutes,
      stepSeconds,
      thresholdKm,
    );
    this.latestConjunctionReport = report;
    return report;
  }

  getLatestConjunctionReport(): ConjunctionScanReport {
    if (!this.latestConjunctionReport) {
      return this.runConjunctionScan();
    }
    return this.latestConjunctionReport;
  }

  getHistoricalConjunctionAlerts(limit = 30) {
    return this.conjunction.getHistoricalAlerts(limit);
  }

  getObservers(): StoredObserverStation[] {
    return this.storage.getObservers();
  }

  createObserver(dto: CreateObserverDto): StoredObserverStation {
    const obs: StoredObserverStation = {
      id: `obs_${uuidv4().slice(0, 8)}`,
      name: dto.name.trim(),
      latitudeDeg: dto.latitudeDeg,
      longitudeDeg: dto.longitudeDeg,
      altitudeKm: dto.altitudeKm ?? 0.05,
      description: dto.description ?? 'Custom ground observer station',
      createdAt: new Date().toISOString(),
    };
    return this.storage.saveObserver(obs);
  }

  deleteObserver(id: string): { deleted: boolean; id: string } {
    return { deleted: this.storage.deleteObserver(id), id };
  }

  exportEphemerisCsv(filter?: TrackedObjectFilterDto): string {
    const snap = this.getLiveSnapshot(filter);
    const headers = [
      'norad_id',
      'name',
      'category',
      'regime',
      'timestamp_utc',
      'lat_deg',
      'lon_deg',
      'alt_km',
      'speed_kms',
      'inclination_deg',
      'eccentricity',
      'period_min',
      'apogee_km',
      'perigee_km',
      'illumination',
    ];
    const rows = snap.satellites.map((s) =>
      [
        s.noradId,
        `"${s.name.replace(/"/g, '""')}"`,
        s.category,
        s.elements.orbitRegime,
        s.timestamp,
        s.geodetic.latitudeDeg,
        s.geodetic.longitudeDeg,
        s.geodetic.altitudeKm,
        s.speedKmS,
        s.elements.inclinationDeg,
        s.elements.eccentricity,
        s.elements.orbitalPeriodMin,
        s.elements.apogeeKm,
        s.elements.perigeeKm,
        s.illumination,
      ].join(','),
    );
    return [headers.join(','), ...rows].join('\n');
  }

  exportCatalogTle(): string {
    return this.storage
      .getAllSatellites()
      .map((s) => `${s.name}\n${s.tleLine1}\n${s.tleLine2}`)
      .join('\n');
  }
}
