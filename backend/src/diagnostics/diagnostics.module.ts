import { Module } from '@nestjs/common';
import { TelemetryModule } from '../telemetry/telemetry.module';
import { DiagnosticsController } from './diagnostics.controller';

@Module({
  imports: [TelemetryModule],
  controllers: [DiagnosticsController],
})
export class DiagnosticsModule {}
