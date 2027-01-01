import { Global, Module } from '@nestjs/common';
import { LifecycleRegistryService } from './lifecycle-registry.service';
import { TransientTraceTokenProvider } from '../providers/correlation-id.provider';
import { RequestTelemetryContext } from '../providers/request-telemetry-context.service';

@Global()
@Module({
  providers: [
    LifecycleRegistryService,
    TransientTraceTokenProvider,
    RequestTelemetryContext,
  ],
  exports: [
    LifecycleRegistryService,
    TransientTraceTokenProvider,
    RequestTelemetryContext,
  ],
})
export class LifecycleModule {}
