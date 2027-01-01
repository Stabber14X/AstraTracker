import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression, Interval } from '@nestjs/schedule';
import { DOMAIN_EVENTS } from '../common/constants/tokens';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';
import { NasaService } from '../nasa/nasa.service';
import { OrbitalService } from '../orbital/orbital.service';

/**
 * NestJS Scheduled Task Engine (`@Interval` & `@Cron`):
 *  - Every 2.5s: Propagates all tracked NORAD objects via SGP4 and emits real-time telemetry ticks
 *  - Every 60s: Runs 3D ECI pairwise Space Situational Awareness conjunction screening
 *  - Every 30m: Refreshes live TLEs from CelesTrak and NASA NeoWs / DONKI space weather feeds
 */
@Injectable()
export class TelemetryScheduler implements OnModuleInit {
  private readonly logger = new Logger(TelemetryScheduler.name);

  constructor(
    private readonly orbitalService: OrbitalService,
    private readonly nasaService: NasaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly lifecycleRegistry: LifecycleRegistryService,
  ) {}

  onModuleInit(): void {
    this.lifecycleRegistry.recordHook(
      'OnModuleInit',
      'TelemetryScheduler',
      'Registered @Interval (2.5s SGP4 tick) and @Cron (SSA screening & live NASA/CelesTrak sync)',
    );
  }

  @Interval(2500)
  handleLivePropagationTick(): void {
    try {
      const snapshot = this.orbitalService.getLiveSnapshot();
      this.eventEmitter.emit(DOMAIN_EVENTS.TELEMETRY_TICK, snapshot);
    } catch (err) {
      this.logger.warn(`Telemetry tick error: ${String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  handlePeriodicConjunctionScreening(): void {
    try {
      const report = this.orbitalService.runConjunctionScan(90, 60, 300);
      this.logger.debug(
        `SSA Conjunction Screen complete: ${report.pairsEvaluated} pairs, ${report.flaggedConjunctions.length} advisories`,
      );
    } catch (err) {
      this.logger.warn(`Conjunction screen failed: ${String(err)}`);
    }
  }

  @Cron(CronExpression.EVERY_30_MINUTES)
  async handleExternalScienceSync(): Promise<void> {
    this.logger.log('Running scheduled 30-minute CelesTrak + NASA telemetry sync');
    await Promise.allSettled([
      this.orbitalService.syncLiveTleCatalog(),
      this.nasaService.getNeoFeed(undefined, 5),
      this.nasaService.getSpaceWeather(14),
    ]);
  }
}
