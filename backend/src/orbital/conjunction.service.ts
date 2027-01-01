import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as satellite from 'satellite.js';
import { v4 as uuidv4 } from 'uuid';
import { DOMAIN_EVENTS } from '../common/constants/tokens';
import {
  SqliteStorageService,
  StoredConjunctionAlert,
  StoredSatelliteRecord,
} from '../storage/sqlite-storage.service';

export interface ConjunctionPairResult {
  id: string;
  primaryNoradId: number;
  primaryName: string;
  secondaryNoradId: number;
  secondaryName: string;
  currentSeparationKm: number;
  minSeparationKm: number;
  relativeVelocityKmS: number;
  tcaIso: string;
  riskLevel: 'NOMINAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL';
}

export interface ConjunctionScanReport {
  scannedAt: string;
  objectsEvaluated: number;
  pairsEvaluated: number;
  lookaheadMinutes: number;
  stepSeconds: number;
  thresholdKm: number;
  closestApproach: ConjunctionPairResult | null;
  flaggedConjunctions: ConjunctionPairResult[];
  topClosestPairs: ConjunctionPairResult[];
}

/**
 * Space Situational Awareness (SSA) Conjunction & Close-Approach Screening Engine.
 * Propagates all tracked orbital objects in 3D ECI coordinates over a future lookahead window,
 * detects Time of Closest Approach (TCA) and relative impact velocity, classifies collision risk,
 * persists alerts to SQLite, and emits domain events (routed to RabbitMQ + WebSockets).
 */
@Injectable()
export class ConjunctionService {
  constructor(
    private readonly storage: SqliteStorageService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  runScreening(
    satellites: StoredSatelliteRecord[],
    lookaheadMinutes = 90,
    stepSeconds = 60,
    thresholdKm = 300,
  ): ConjunctionScanReport {
    const nowMs = Date.now();
    const steps = Math.max(2, Math.floor((lookaheadMinutes * 60) / stepSeconds));
    const satrecs = satellites.map((s) => ({
      record: s,
      satrec: satellite.twoline2satrec(s.tleLine1, s.tleLine2),
    }));

    // Pre-propagate all satellites at each epoch step: O(N * T) instead of O(N^2 * T)
    const sampleTimes: Date[] = [];
    for (let k = 0; k <= steps; k++) {
      sampleTimes.push(new Date(nowMs + k * stepSeconds * 1000));
    }

    type StateVec = {
      px: number;
      py: number;
      pz: number;
      vx: number;
      vy: number;
      vz: number;
    } | null;

    const trajectories: StateVec[][] = satrecs.map(({ satrec }) =>
      sampleTimes.map((t) => {
        const pv = satellite.propagate(satrec, t);
        if (
          !pv.position ||
          !pv.velocity ||
          typeof pv.position === 'boolean' ||
          typeof pv.velocity === 'boolean' ||
          !Number.isFinite(pv.position.x)
        ) {
          return null;
        }
        return {
          px: pv.position.x,
          py: pv.position.y,
          pz: pv.position.z,
          vx: pv.velocity.x,
          vy: pv.velocity.y,
          vz: pv.velocity.z,
        };
      }),
    );

    const allPairs: ConjunctionPairResult[] = [];
    let pairsEvaluated = 0;

    for (let i = 0; i < satrecs.length; i++) {
      for (let j = i + 1; j < satrecs.length; j++) {
        const trajA = trajectories[i];
        const trajB = trajectories[j];
        pairsEvaluated++;

        let minDist = Infinity;
        let minStepIdx = 0;
        let relVelAtTca = 0;
        let currentSep = Infinity;

        for (let k = 0; k <= steps; k++) {
          const a = trajA[k];
          const b = trajB[k];
          if (!a || !b) continue;

          const dx = a.px - b.px;
          const dy = a.py - b.py;
          const dz = a.pz - b.pz;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (k === 0) currentSep = dist;

          if (dist < minDist) {
            minDist = dist;
            minStepIdx = k;
            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const dvz = a.vz - b.vz;
            relVelAtTca = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
          }
        }

        if (!Number.isFinite(minDist)) continue;

        const riskLevel = this.classifyRisk(minDist);
        allPairs.push({
          id: `conj_${satrecs[i].record.noradId}_${satrecs[j].record.noradId}_${minStepIdx}`,
          primaryNoradId: satrecs[i].record.noradId,
          primaryName: satrecs[i].record.name,
          secondaryNoradId: satrecs[j].record.noradId,
          secondaryName: satrecs[j].record.name,
          currentSeparationKm: Number(
            (Number.isFinite(currentSep) ? currentSep : minDist).toFixed(2),
          ),
          minSeparationKm: Number(minDist.toFixed(2)),
          relativeVelocityKmS: Number(relVelAtTca.toFixed(3)),
          tcaIso: sampleTimes[minStepIdx].toISOString(),
          riskLevel,
        });
      }
    }

    allPairs.sort((a, b) => a.minSeparationKm - b.minSeparationKm);
    const flagged = allPairs.filter((p) => p.minSeparationKm <= thresholdKm);
    const topClosest = allPairs.slice(0, 12);

    // Persist and emit domain event for top flagged conjunctions
    const detectedAt = new Date().toISOString();
    for (const pair of flagged.slice(0, 5)) {
      const stored: StoredConjunctionAlert = {
        id: `ca_${uuidv4().slice(0, 10)}`,
        primaryNoradId: pair.primaryNoradId,
        primaryName: pair.primaryName,
        secondaryNoradId: pair.secondaryNoradId,
        secondaryName: pair.secondaryName,
        separationKm: pair.minSeparationKm,
        relativeVelocityKmS: pair.relativeVelocityKmS,
        tcaIso: pair.tcaIso,
        riskLevel: pair.riskLevel,
        detectedAt,
      };
      this.storage.saveConjunctionAlert(stored);
      this.eventEmitter.emit(DOMAIN_EVENTS.CONJUNCTION_ALERT, stored);
    }

    return {
      scannedAt: detectedAt,
      objectsEvaluated: satellites.length,
      pairsEvaluated,
      lookaheadMinutes,
      stepSeconds,
      thresholdKm,
      closestApproach: allPairs[0] ?? null,
      flaggedConjunctions: flagged.slice(0, 20),
      topClosestPairs: topClosest,
    };
  }

  getHistoricalAlerts(limit = 30): StoredConjunctionAlert[] {
    return this.storage.getRecentConjunctionAlerts(limit);
  }

  private classifyRisk(
    minSeparationKm: number,
  ): 'NOMINAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL' {
    if (minSeparationKm <= 10) return 'CRITICAL';
    if (minSeparationKm <= 50) return 'WARNING';
    if (minSeparationKm <= 300) return 'ADVISORY';
    return 'NOMINAL';
  }
}
