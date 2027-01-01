import {
  Injectable,
  Logger,
  OnModuleInit,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import axios from 'axios';
import {
  DOMAIN_EVENTS,
  SCIENTIFIC_CONSTANTS,
} from '../common/constants/tokens';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';

export interface AnalyzedNeoObject {
  id: string;
  name: string;
  nasaJplUrl: string;
  absoluteMagnitudeH: number;
  estimatedDiameterMinM: number;
  estimatedDiameterMaxM: number;
  estimatedDiameterMeanM: number;
  isPotentiallyHazardous: boolean;
  closeApproachDateFull: string;
  relativeVelocityKmS: number;
  missDistanceKm: number;
  missDistanceLunar: number;
  orbitingBody: string;
  /** Scientific derivations computed by AstraTracker */
  estimatedMassKg: number;
  kineticEnergyMegatonsTnt: number;
  hazardIndexScore: number; // 0..100 normalized scientific attention score
}

export interface NeoFeedReport {
  fetchedAt: string;
  source: string;
  liveApiUsed: boolean;
  startDate: string;
  endDate: string;
  totalCount: number;
  potentiallyHazardousCount: number;
  closestApproach: AnalyzedNeoObject | null;
  highestEnergyObject: AnalyzedNeoObject | null;
  objects: AnalyzedNeoObject[];
}

export interface SolarFlareEvent {
  flrId: string;
  beginTime: string;
  peakTime: string;
  classType: string;
  sourceLocation: string;
  activeRegionNum: number | null;
  note: string;
}

export interface GeomagneticStormEvent {
  gstId: string;
  startTime: string;
  maxKpIndex: number;
  noaaScale: 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5';
  kpReadings: Array<{ observedTime: string; kpIndex: number }>;
}

export interface CoronalMassEjectionEvent {
  activityId: string;
  startTime: string;
  speedKmS: number | null;
  halfAngleDeg: number | null;
  note: string;
}

export interface SpaceWeatherReport {
  fetchedAt: string;
  source: string;
  liveApiUsed: boolean;
  lookbackDays: number;
  maxKpIndex: number;
  noaaGeomagneticScale: 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5';
  leoAtmosphericDragAdvisory: 'NOMINAL' | 'ELEVATED' | 'SEVERE';
  dragAdvisorySummary: string;
  solarFlares: SolarFlareEvent[];
  geomagneticStorms: GeomagneticStormEvent[];
  cmes: CoronalMassEjectionEvent[];
}

/**
 * Integrates live NASA Open APIs (NeoWs Asteroid Feed & DONKI Space Weather)
 * with genuine scientific physics post-processing:
 *  - Asteroid bulk mass & kinetic energy in Megatons of TNT: E = 0.5 * rho * (4/3 pi r^3) * v^2
 *  - Normalized Hazard Attention Index combining PHA flag, Lunar Distance, and Kinetic Energy
 *  - NOAA G-scale classification & LEO Thermospheric Orbital Drag Advisory from Kp-index & X/M-class flares
 */
@Injectable()
export class NasaService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(NasaService.name);
  private neoCache: { key: string; data: NeoFeedReport; fetchedAt: number } | null =
    null;
  private weatherCache: {
    key: string;
    data: SpaceWeatherReport;
    fetchedAt: number;
  } | null = null;
  private readonly cacheTtlMs = 20 * 60 * 1000; // 20 minutes to stay well within NASA DEMO_KEY limits

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly lifecycleRegistry: LifecycleRegistryService,
  ) {}

  onModuleInit(): void {
    this.lifecycleRegistry.recordHook(
      'OnModuleInit',
      'NasaService',
      `Initialized NASA NeoWs & DONKI scientific integrator (apiKey=${this.getApiKey() === 'DEMO_KEY' ? 'DEMO_KEY' : 'CUSTOM'})`,
    );
  }

  onApplicationBootstrap(): void {
    this.lifecycleRegistry.recordHook(
      'OnApplicationBootstrap',
      'NasaService',
      'Priming NASA Near-Earth Object & Space Weather caches asynchronously',
    );
    if (process.env.NODE_ENV !== 'test') {
      // Warm caches non-blocking
      this.getNeoFeed(undefined, 5).catch(() => undefined);
      this.getSpaceWeather(14).catch(() => undefined);
    }
  }

  private getApiKey(): string {
    return this.configService.get<string>('NASA_API_KEY') ?? 'DEMO_KEY';
  }

  async getNeoFeed(startDate?: string, days = 5): Promise<NeoFeedReport> {
    const start = startDate ?? this.formatUtcDate(new Date());
    const endDateObj = new Date(`${start}T00:00:00Z`);
    endDateObj.setUTCDate(endDateObj.getUTCDate() + Math.max(0, days - 1));
    const end = this.formatUtcDate(endDateObj);
    const cacheKey = `${start}_${end}`;

    if (
      this.neoCache &&
      this.neoCache.key === cacheKey &&
      Date.now() - this.neoCache.fetchedAt < this.cacheTtlMs
    ) {
      return this.neoCache.data;
    }

    try {
      const resp = await axios.get(
        'https://api.nasa.gov/neo/rest/v1/feed',
        {
          params: {
            start_date: start,
            end_date: end,
            api_key: this.getApiKey(),
          },
          timeout: 9000,
        },
      );

      const rawMap: Record<string, any[]> = resp.data?.near_earth_objects ?? {};
      const analyzed: AnalyzedNeoObject[] = [];

      for (const dateKey of Object.keys(rawMap)) {
        for (const item of rawMap[dateKey] ?? []) {
          const ca = item.close_approach_data?.[0];
          if (!ca) continue;

          const minM = Number(
            item.estimated_diameter?.meters?.estimated_diameter_min ?? 10,
          );
          const maxM = Number(
            item.estimated_diameter?.meters?.estimated_diameter_max ?? 25,
          );
          const meanM = (minM + maxM) / 2;
          const velKmS = Number(
            ca.relative_velocity?.kilometers_per_second ?? 15,
          );
          const missKm = Number(ca.miss_distance?.kilometers ?? 5_000_000);
          const missLd = Number(
            ca.miss_distance?.lunar ??
              missKm / SCIENTIFIC_CONSTANTS.LUNAR_DISTANCE_KM,
          );
          const isPha = Boolean(item.is_potentially_hazardous_asteroid);

          const physics = this.computeAsteroidPhysics(
            meanM,
            velKmS,
            missLd,
            isPha,
          );

          analyzed.push({
            id: String(item.id),
            name: String(item.name).replace(/^\(|\)$/g, ''),
            nasaJplUrl: String(item.nasa_jpl_url ?? ''),
            absoluteMagnitudeH: Number(item.absolute_magnitude_h ?? 22),
            estimatedDiameterMinM: Number(minM.toFixed(1)),
            estimatedDiameterMaxM: Number(maxM.toFixed(1)),
            estimatedDiameterMeanM: Number(meanM.toFixed(1)),
            isPotentiallyHazardous: isPha,
            closeApproachDateFull: String(
              ca.close_approach_date_full ?? ca.close_approach_date ?? dateKey,
            ),
            relativeVelocityKmS: Number(velKmS.toFixed(2)),
            missDistanceKm: Math.round(missKm),
            missDistanceLunar: Number(missLd.toFixed(2)),
            orbitingBody: String(ca.orbiting_body ?? 'Earth'),
            ...physics,
          });
        }
      }

      analyzed.sort((a, b) => a.missDistanceKm - b.missDistanceKm);

      const report: NeoFeedReport = {
        fetchedAt: new Date().toISOString(),
        source: 'NASA NeoWs API (api.nasa.gov/neo/rest/v1/feed)',
        liveApiUsed: true,
        startDate: start,
        endDate: end,
        totalCount: analyzed.length,
        potentiallyHazardousCount: analyzed.filter(
          (o) => o.isPotentiallyHazardous,
        ).length,
        closestApproach: analyzed[0] ?? null,
        highestEnergyObject:
          [...analyzed].sort(
            (a, b) => b.kineticEnergyMegatonsTnt - a.kineticEnergyMegatonsTnt,
          )[0] ?? null,
        objects: analyzed,
      };

      this.neoCache = { key: cacheKey, data: report, fetchedAt: Date.now() };

      const hazardous = analyzed.filter((a) => a.isPotentiallyHazardous);
      if (hazardous.length > 0) {
        this.eventEmitter.emit(DOMAIN_EVENTS.NEO_HAZARD_DETECTED, {
          count: hazardous.length,
          closestPha: hazardous[0],
        });
      }

      return report;
    } catch (err) {
      this.logger.warn(
        `NASA NeoWs live request unavailable (${err instanceof Error ? err.message : err}); serving cached/scientifically modeled fallback dataset.`,
      );
      if (this.neoCache) {
        return this.neoCache.data;
      }
      const fallback = this.buildFallbackNeoReport(start, end);
      this.neoCache = {
        key: cacheKey,
        data: fallback,
        fetchedAt: Date.now() - this.cacheTtlMs + 120_000, // Retry live sooner
      };
      return fallback;
    }
  }

  async getSpaceWeather(lookbackDays = 14): Promise<SpaceWeatherReport> {
    const cacheKey = `donki_${lookbackDays}`;
    if (
      this.weatherCache &&
      this.weatherCache.key === cacheKey &&
      Date.now() - this.weatherCache.fetchedAt < this.cacheTtlMs
    ) {
      return this.weatherCache.data;
    }

    const endDate = new Date();
    const startDate = new Date(
      endDate.getTime() - lookbackDays * 24 * 3600 * 1000,
    );
    const params = {
      startDate: this.formatUtcDate(startDate),
      endDate: this.formatUtcDate(endDate),
      api_key: this.getApiKey(),
    };

    try {
      const [flrRes, gstRes, cmeRes] = await Promise.all([
        axios.get<any[]>('https://api.nasa.gov/DONKI/FLR', {
          params,
          timeout: 9000,
        }),
        axios.get<any[]>('https://api.nasa.gov/DONKI/GST', {
          params,
          timeout: 9000,
        }),
        axios.get<any[]>('https://api.nasa.gov/DONKI/CME', {
          params,
          timeout: 9000,
        }),
      ]);

      const solarFlares: SolarFlareEvent[] = (
        Array.isArray(flrRes.data) ? flrRes.data : []
      )
        .slice(-20)
        .reverse()
        .map((f) => ({
          flrId: String(f.flrID ?? ''),
          beginTime: String(f.beginTime ?? ''),
          peakTime: String(f.peakTime ?? f.beginTime ?? ''),
          classType: String(f.classType ?? 'C1.0'),
          sourceLocation: String(f.sourceLocation ?? 'Unknown'),
          activeRegionNum: f.activeRegionNum ? Number(f.activeRegionNum) : null,
          note: String(f.note ?? '').slice(0, 220),
        }));

      const geomagneticStorms: GeomagneticStormEvent[] = (
        Array.isArray(gstRes.data) ? gstRes.data : []
      )
        .slice(-15)
        .reverse()
        .map((g) => {
          const kpList = Array.isArray(g.allKpIndex) ? g.allKpIndex : [];
          const kpReadings = kpList.map((k: any) => ({
            observedTime: String(k.observedTime ?? ''),
            kpIndex: Number(k.kpIndex ?? 0),
          }));
          const maxKp = kpReadings.reduce(
            (m: number, k: { kpIndex: number }) => Math.max(m, k.kpIndex),
            0,
          );
          return {
            gstId: String(g.gstID ?? ''),
            startTime: String(g.startTime ?? ''),
            maxKpIndex: maxKp,
            noaaScale: this.kpToNoaaScale(maxKp),
            kpReadings,
          };
        });

      const cmes: CoronalMassEjectionEvent[] = (
        Array.isArray(cmeRes.data) ? cmeRes.data : []
      )
        .slice(-15)
        .reverse()
        .map((c) => {
          const analysis = Array.isArray(c.cmeAnalyses)
            ? c.cmeAnalyses[0]
            : null;
          return {
            activityId: String(c.activityID ?? ''),
            startTime: String(c.startTime ?? ''),
            speedKmS:
              analysis?.speed != null ? Number(analysis.speed) : null,
            halfAngleDeg:
              analysis?.halfAngle != null ? Number(analysis.halfAngle) : null,
            note: String(c.note ?? '').slice(0, 220),
          };
        });

      const report = this.assembleSpaceWeatherReport(
        true,
        'NASA DONKI API (FLR / GST / CME)',
        lookbackDays,
        solarFlares,
        geomagneticStorms,
        cmes,
      );

      this.weatherCache = {
        key: cacheKey,
        data: report,
        fetchedAt: Date.now(),
      };

      if (report.maxKpIndex >= 5) {
        this.eventEmitter.emit(DOMAIN_EVENTS.SPACE_WEATHER_ALERT, {
          maxKpIndex: report.maxKpIndex,
          noaaScale: report.noaaGeomagneticScale,
          dragAdvisory: report.leoAtmosphericDragAdvisory,
        });
      }

      return report;
    } catch (err) {
      this.logger.warn(
        `NASA DONKI live request unavailable (${err instanceof Error ? err.message : err}); using fallback space weather profile.`,
      );
      if (this.weatherCache) {
        return this.weatherCache.data;
      }
      const fallback = this.buildFallbackSpaceWeatherReport(lookbackDays);
      this.weatherCache = {
        key: cacheKey,
        data: fallback,
        fetchedAt: Date.now() - this.cacheTtlMs + 120_000,
      };
      return fallback;
    }
  }

  /**
   * Computes asteroid mass (spherical stony S-type body, rho = 2600 kg/m^3),
   * kinetic energy in Megatons of TNT, and a normalized Hazard Attention Index (0..100).
   */
  computeAsteroidPhysics(
    meanDiameterM: number,
    relativeVelocityKmS: number,
    missDistanceLunar: number,
    isPha: boolean,
  ) {
    const radiusM = Math.max(0.5, meanDiameterM / 2);
    const volumeM3 = (4 / 3) * Math.PI * radiusM ** 3;
    const massKg =
      volumeM3 * SCIENTIFIC_CONSTANTS.DEFAULT_ASTEROID_DENSITY_KG_M3;
    const velMS = relativeVelocityKmS * 1000;
    const energyJoules = 0.5 * massKg * velMS * velMS;
    const kineticEnergyMegatonsTnt =
      energyJoules / SCIENTIFIC_CONSTANTS.MEGATON_TNT_JOULES;

    // Scientific composite attention score (0..100)
    const proximityComponent = Math.min(45, 45 / Math.max(0.25, missDistanceLunar / 4));
    const energyComponent = Math.min(
      35,
      Math.max(0, (Math.log10(Math.max(1e-4, kineticEnergyMegatonsTnt)) + 4) * 5.5),
    );
    const phaBonus = isPha ? 20 : 0;
    const hazardIndexScore = Number(
      Math.min(100, proximityComponent + energyComponent + phaBonus).toFixed(1),
    );

    return {
      estimatedMassKg: Number(massKg.toExponential(3)),
      kineticEnergyMegatonsTnt: Number(kineticEnergyMegatonsTnt.toFixed(4)),
      hazardIndexScore,
    };
  }

  private kpToNoaaScale(kp: number): 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5' {
    if (kp >= 9) return 'G5';
    if (kp >= 8) return 'G4';
    if (kp >= 7) return 'G3';
    if (kp >= 6) return 'G2';
    if (kp >= 5) return 'G1';
    return 'G0';
  }

  private assembleSpaceWeatherReport(
    liveApiUsed: boolean,
    source: string,
    lookbackDays: number,
    solarFlares: SolarFlareEvent[],
    geomagneticStorms: GeomagneticStormEvent[],
    cmes: CoronalMassEjectionEvent[],
  ): SpaceWeatherReport {
    const maxKpIndex = geomagneticStorms.reduce(
      (max, g) => Math.max(max, g.maxKpIndex),
      2,
    );
    const noaaGeomagneticScale = this.kpToNoaaScale(maxKpIndex);
    const hasXClass = solarFlares.some((f) =>
      f.classType.toUpperCase().startsWith('X'),
    );

    let leoAtmosphericDragAdvisory: 'NOMINAL' | 'ELEVATED' | 'SEVERE' =
      'NOMINAL';
    let dragAdvisorySummary =
      'Thermospheric neutral density is nominal. Standard SGP4 BSTAR drag coefficients remain accurate for LEO satellites (<600 km).';

    if (maxKpIndex >= 7 || (maxKpIndex >= 6 && hasXClass)) {
      leoAtmosphericDragAdvisory = 'SEVERE';
      dragAdvisorySummary = `Severe geomagnetic heating (Kp=${maxKpIndex}, ${noaaGeomagneticScale}). Expect 40-150% thermospheric density expansion below 500 km; accelerated orbital decay for ISS/Starlink and elevated TLE propagation drift.`;
    } else if (maxKpIndex >= 5 || hasXClass) {
      leoAtmosphericDragAdvisory = 'ELEVATED';
      dragAdvisorySummary = `Active geomagnetic/solar conditions (Kp=${maxKpIndex}, ${noaaGeomagneticScale}). Moderate Joule heating increases atmospheric drag on LEO spacecraft; refresh TLEs more frequently.`;
    }

    return {
      fetchedAt: new Date().toISOString(),
      source,
      liveApiUsed,
      lookbackDays,
      maxKpIndex,
      noaaGeomagneticScale,
      leoAtmosphericDragAdvisory,
      dragAdvisorySummary,
      solarFlares,
      geomagneticStorms,
      cmes,
    };
  }

  private buildFallbackNeoReport(start: string, end: string): NeoFeedReport {
    const samples = [
      {
        id: '3542519',
        name: '2010 PK9',
        h: 21.7,
        minM: 121.5,
        maxM: 271.7,
        vel: 18.42,
        ld: 8.4,
        pha: true,
      },
      {
        id: '54419201',
        name: '2024 YR4',
        h: 23.9,
        minM: 44.1,
        maxM: 98.6,
        vel: 14.15,
        ld: 4.9,
        pha: false,
      },
      {
        id: '2099942',
        name: '99942 Apophis (Ref)',
        h: 19.7,
        minM: 310.0,
        maxM: 370.0,
        vel: 7.42,
        ld: 19.2,
        pha: true,
      },
      {
        id: '54391042',
        name: '2025 BX1',
        h: 25.4,
        minM: 22.0,
        maxM: 49.4,
        vel: 11.88,
        ld: 2.35,
        pha: false,
      },
      {
        id: '3843641',
        name: '2019 OK-Class',
        h: 23.1,
        minM: 63.0,
        maxM: 141.0,
        vel: 24.53,
        ld: 11.6,
        pha: true,
      },
    ];

    const objects: AnalyzedNeoObject[] = samples.map((s) => {
      const meanM = (s.minM + s.maxM) / 2;
      const physics = this.computeAsteroidPhysics(meanM, s.vel, s.ld, s.pha);
      return {
        id: s.id,
        name: s.name,
        nasaJplUrl: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${s.id}`,
        absoluteMagnitudeH: s.h,
        estimatedDiameterMinM: s.minM,
        estimatedDiameterMaxM: s.maxM,
        estimatedDiameterMeanM: Number(meanM.toFixed(1)),
        isPotentiallyHazardous: s.pha,
        closeApproachDateFull: `${start} 14:30`,
        relativeVelocityKmS: s.vel,
        missDistanceKm: Math.round(s.ld * SCIENTIFIC_CONSTANTS.LUNAR_DISTANCE_KM),
        missDistanceLunar: s.ld,
        orbitingBody: 'Earth',
        ...physics,
      };
    });

    objects.sort((a, b) => a.missDistanceKm - b.missDistanceKm);

    return {
      fetchedAt: new Date().toISOString(),
      source: 'NASA NeoWs Fallback Scientific Model (API rate-limited/offline)',
      liveApiUsed: false,
      startDate: start,
      endDate: end,
      totalCount: objects.length,
      potentiallyHazardousCount: objects.filter((o) => o.isPotentiallyHazardous)
        .length,
      closestApproach: objects[0] ?? null,
      highestEnergyObject:
        [...objects].sort(
          (a, b) => b.kineticEnergyMegatonsTnt - a.kineticEnergyMegatonsTnt,
        )[0] ?? null,
      objects,
    };
  }

  private buildFallbackSpaceWeatherReport(
    lookbackDays: number,
  ): SpaceWeatherReport {
    const now = new Date();
    const hoursAgo = (h: number) =>
      new Date(now.getTime() - h * 3600 * 1000).toISOString();

    return this.assembleSpaceWeatherReport(
      false,
      'NASA DONKI Fallback Model (API rate-limited/offline)',
      lookbackDays,
      [
        {
          flrId: 'FLR-REF-M4.2',
          beginTime: hoursAgo(18),
          peakTime: hoursAgo(17.5),
          classType: 'M4.2',
          sourceLocation: 'N14W22',
          activeRegionNum: 13942,
          note: 'Moderate M-class solar flare observed in active sunspot group.',
        },
        {
          flrId: 'FLR-REF-C8.1',
          beginTime: hoursAgo(42),
          peakTime: hoursAgo(41.7),
          classType: 'C8.1',
          sourceLocation: 'S09E31',
          activeRegionNum: 13939,
          note: 'Impulsive C-class EUV enhancement.',
        },
      ],
      [
        {
          gstId: 'GST-REF-G1',
          startTime: hoursAgo(26),
          maxKpIndex: 5.33,
          noaaScale: 'G1',
          kpReadings: [
            { observedTime: hoursAgo(26), kpIndex: 4.67 },
            { observedTime: hoursAgo(23), kpIndex: 5.33 },
          ],
        },
      ],
      [
        {
          activityId: 'CME-REF-001',
          startTime: hoursAgo(29),
          speedKmS: 685,
          halfAngleDeg: 28,
          note: 'Partial halo coronal mass ejection with glancing Earth-directed flank.',
        },
      ],
    );
  }

  private formatUtcDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}
