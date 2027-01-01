import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';

export interface StoredSatelliteRecord {
  noradId: number;
  name: string;
  category: string;
  tleLine1: string;
  tleLine2: string;
  source: string;
  updatedAt: string;
}

export interface StoredObserverStation {
  id: string;
  name: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  description: string;
  createdAt: string;
}

export interface StoredConjunctionAlert {
  id: string;
  primaryNoradId: number;
  primaryName: string;
  secondaryNoradId: number;
  secondaryName: string;
  separationKm: number;
  relativeVelocityKmS: number;
  tcaIso: string;
  riskLevel: 'NOMINAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL';
  detectedAt: string;
}

export interface StoredBrokerAudit {
  id: string;
  exchange: string;
  routingKey: string;
  direction: 'PUBLISH' | 'CONSUME';
  mode: 'rabbitmq' | 'in-memory-fallback';
  payloadSummary: string;
  createdAt: string;
}

/**
 * Persistent SQLite Storage Engine powered by Node 24's native `node:sqlite` (`DatabaseSync`).
 * Stores TLE orbital catalogs, ground observer stations, conjunction alerts, and RabbitMQ audit logs.
 */
@Injectable()
export class SqliteStorageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SqliteStorageService.name);
  private db: any;
  private dbPath = '';

  constructor(
    private readonly configService: ConfigService,
    private readonly lifecycleRegistry: LifecycleRegistryService,
  ) {}

  onModuleInit(): void {
    const configuredPath =
      this.configService.get<string>('SQLITE_DB_PATH') ??
      './data/astratracker.sqlite';
    this.dbPath = path.resolve(process.cwd(), configuredPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite');
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.initializeSchema();
    this.seedDefaultObservers();

    this.lifecycleRegistry.recordHook(
      'OnModuleInit',
      'SqliteStorageService',
      `Opened persistent SQLite database at ${this.dbPath}`,
    );
  }

  onModuleDestroy(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch (err) {
        this.logger.warn(`Error closing SQLite database: ${String(err)}`);
      }
    }
    this.lifecycleRegistry.recordHook(
      'OnModuleDestroy',
      'SqliteStorageService',
      'Closed SQLite storage connection cleanly',
    );
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS satellites (
        norad_id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        tle_line1 TEXT NOT NULL,
        tle_line2 TEXT NOT NULL,
        source TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS observers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        latitude_deg REAL NOT NULL,
        longitude_deg REAL NOT NULL,
        altitude_km REAL NOT NULL,
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS conjunction_alerts (
        id TEXT PRIMARY KEY,
        primary_norad_id INTEGER NOT NULL,
        primary_name TEXT NOT NULL,
        secondary_norad_id INTEGER NOT NULL,
        secondary_name TEXT NOT NULL,
        separation_km REAL NOT NULL,
        relative_velocity_kms REAL NOT NULL,
        tca_iso TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        detected_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS broker_audit (
        id TEXT PRIMARY KEY,
        exchange TEXT NOT NULL,
        routing_key TEXT NOT NULL,
        direction TEXT NOT NULL,
        mode TEXT NOT NULL,
        payload_summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private seedDefaultObservers(): void {
    const countRow = this.db
      .prepare('SELECT COUNT(*) as cnt FROM observers')
      .get() as { cnt: number };
    if (countRow.cnt > 0) {
      return;
    }

    const defaults: StoredObserverStation[] = [
      {
        id: 'dsn-goldstone',
        name: 'NASA Goldstone DSN',
        latitudeDeg: 35.4267,
        longitudeDeg: -116.89,
        altitudeKm: 1.031,
        description: 'Mojave Desert Deep Space Communications Complex (USA)',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ksc-florida',
        name: 'Kennedy Space Center',
        latitudeDeg: 28.5729,
        longitudeDeg: -80.649,
        altitudeKm: 0.003,
        description: 'NASA Launch Complex 39A, Cape Canaveral (USA)',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'esa-kourou',
        name: 'ESA Kourou Ground Station',
        latitudeDeg: 5.236,
        longitudeDeg: -52.7686,
        altitudeKm: 0.015,
        description: 'Guiana Space Centre Equatorial Tracking Station',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'islamabad-suparco',
        name: 'Islamabad Space Observatory',
        latitudeDeg: 33.6844,
        longitudeDeg: 73.0479,
        altitudeKm: 0.54,
        description: 'Northern South Asia Optical & RF Tracking Station',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'greenwich-rog',
        name: 'Royal Observatory Greenwich',
        latitudeDeg: 51.4769,
        longitudeDeg: -0.0005,
        altitudeKm: 0.047,
        description: 'Prime Meridian Reference Observatory (UK)',
        createdAt: new Date().toISOString(),
      },
    ];

    const insert = this.db.prepare(`
      INSERT OR REPLACE INTO observers
        (id, name, latitude_deg, longitude_deg, altitude_km, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const obs of defaults) {
      insert.run(
        obs.id,
        obs.name,
        obs.latitudeDeg,
        obs.longitudeDeg,
        obs.altitudeKm,
        obs.description,
        obs.createdAt,
      );
    }
  }

  upsertSatellites(records: StoredSatelliteRecord[]): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO satellites
        (norad_id, name, category, tle_line1, tle_line2, source, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of records) {
      stmt.run(
        r.noradId,
        r.name,
        r.category,
        r.tleLine1,
        r.tleLine2,
        r.source,
        r.updatedAt,
      );
    }
  }

  getAllSatellites(): StoredSatelliteRecord[] {
    const rows = this.db
      .prepare(
        `SELECT norad_id as noradId, name, category, tle_line1 as tleLine1,
                tle_line2 as tleLine2, source, updated_at as updatedAt
         FROM satellites ORDER BY norad_id ASC`,
      )
      .all();
    return rows as StoredSatelliteRecord[];
  }

  getSatelliteByNoradId(noradId: number): StoredSatelliteRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT norad_id as noradId, name, category, tle_line1 as tleLine1,
                tle_line2 as tleLine2, source, updated_at as updatedAt
         FROM satellites WHERE norad_id = ?`,
      )
      .get(noradId);
    return row as StoredSatelliteRecord | undefined;
  }

  getObservers(): StoredObserverStation[] {
    return this.db
      .prepare(
        `SELECT id, name, latitude_deg as latitudeDeg, longitude_deg as longitudeDeg,
                altitude_km as altitudeKm, description, created_at as createdAt
         FROM observers ORDER BY created_at ASC`,
      )
      .all() as StoredObserverStation[];
  }

  saveObserver(obs: StoredObserverStation): StoredObserverStation {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO observers
          (id, name, latitude_deg, longitude_deg, altitude_km, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        obs.id,
        obs.name,
        obs.latitudeDeg,
        obs.longitudeDeg,
        obs.altitudeKm,
        obs.description,
        obs.createdAt,
      );
    return obs;
  }

  deleteObserver(id: string): boolean {
    const res = this.db.prepare('DELETE FROM observers WHERE id = ?').run(id);
    return Number(res.changes ?? 0) > 0;
  }

  saveConjunctionAlert(alert: StoredConjunctionAlert): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO conjunction_alerts
          (id, primary_norad_id, primary_name, secondary_norad_id, secondary_name,
           separation_km, relative_velocity_kms, tca_iso, risk_level, detected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        alert.id,
        alert.primaryNoradId,
        alert.primaryName,
        alert.secondaryNoradId,
        alert.secondaryName,
        alert.separationKm,
        alert.relativeVelocityKmS,
        alert.tcaIso,
        alert.riskLevel,
        alert.detectedAt,
      );

    // Keep table bounded to latest 250 alerts
    this.db.exec(`
      DELETE FROM conjunction_alerts WHERE id NOT IN (
        SELECT id FROM conjunction_alerts ORDER BY detected_at DESC LIMIT 250
      );
    `);
  }

  getRecentConjunctionAlerts(limit = 50): StoredConjunctionAlert[] {
    return this.db
      .prepare(
        `SELECT id, primary_norad_id as primaryNoradId, primary_name as primaryName,
                secondary_norad_id as secondaryNoradId, secondary_name as secondaryName,
                separation_km as separationKm, relative_velocity_kms as relativeVelocityKmS,
                tca_iso as tcaIso, risk_level as riskLevel, detected_at as detectedAt
         FROM conjunction_alerts ORDER BY detected_at DESC LIMIT ?`,
      )
      .all(limit) as StoredConjunctionAlert[];
  }

  recordBrokerAudit(entry: StoredBrokerAudit): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO broker_audit
          (id, exchange, routing_key, direction, mode, payload_summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        entry.exchange,
        entry.routingKey,
        entry.direction,
        entry.mode,
        entry.payloadSummary,
        entry.createdAt,
      );

    this.db.exec(`
      DELETE FROM broker_audit WHERE id NOT IN (
        SELECT id FROM broker_audit ORDER BY created_at DESC LIMIT 300
      );
    `);
  }

  getRecentBrokerAudit(limit = 50): StoredBrokerAudit[] {
    return this.db
      .prepare(
        `SELECT id, exchange, routing_key as routingKey, direction, mode,
                payload_summary as payloadSummary, created_at as createdAt
         FROM broker_audit ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit) as StoredBrokerAudit[];
  }

  getStats() {
    const sat = this.db.prepare('SELECT COUNT(*) as c FROM satellites').get() as { c: number };
    const obs = this.db.prepare('SELECT COUNT(*) as c FROM observers').get() as { c: number };
    const conj = this.db.prepare('SELECT COUNT(*) as c FROM conjunction_alerts').get() as { c: number };
    const mq = this.db.prepare('SELECT COUNT(*) as c FROM broker_audit').get() as { c: number };
    return {
      engine: 'node:sqlite (WAL mode)',
      dbPath: this.dbPath,
      satellitesCached: sat.c,
      observersStored: obs.c,
      conjunctionAlertsStored: conj.c,
      brokerAuditRecords: mq.c,
    };
  }
}
