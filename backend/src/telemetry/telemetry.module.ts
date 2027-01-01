import { Module } from '@nestjs/common';
import { NasaModule } from '../nasa/nasa.module';
import { TelemetryGateway } from './telemetry.gateway';
import { TelemetryListeners } from './telemetry.listeners';
import { TelemetryScheduler } from './telemetry.scheduler';

@Module({
  imports: [NasaModule],
  providers: [TelemetryGateway, TelemetryListeners, TelemetryScheduler],
  exports: [TelemetryGateway],
})
export class TelemetryModule {}
