import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiProperty, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';
import { RabbitMqBrokerService } from '../broker/rabbitmq-broker.service';
import { Public } from '../common/decorators/public.decorator';
import { TrackMetric } from '../common/decorators/track-metric.decorator';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';
import { TransientTraceTokenProvider } from '../common/providers/correlation-id.provider';
import { RequestTelemetryContext } from '../common/providers/request-telemetry-context.service';
import { SqliteStorageService } from '../storage/sqlite-storage.service';
import { TelemetryGateway } from '../telemetry/telemetry.gateway';

class PublishTestBrokerMessageDto {
  @ApiProperty({ example: 'alerts.conjunction.manual_test' })
  @IsString()
  routingKey!: string;

  @ApiProperty({ example: { note: 'Supervisor RabbitMQ architecture verification' } })
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

/**
 * Diagnostics & NestJS Architecture Showcase Controller.
 * Exposes live Lifecycle Hook timelines, Request/Transient/Singleton DI scope proof,
 * Request Pipeline execution traces, RabbitMQ topology & message logs, and SQLite health.
 */
@ApiTags('NestJS Architecture, Lifecycles & RabbitMQ Inspector')
@Controller('diagnostics')
export class DiagnosticsController {
  constructor(
    private readonly lifecycleRegistry: LifecycleRegistryService,
    private readonly broker: RabbitMqBrokerService,
    private readonly storage: SqliteStorageService,
    private readonly gateway: TelemetryGateway,
    private readonly requestContext: RequestTelemetryContext,
    private readonly transientProvider: TransientTraceTokenProvider,
  ) {}

  @Public()
  @Get('overview')
  @TrackMetric('diagnostics.architecture_overview')
  @ApiOperation({
    summary:
      'Complete live inspection of NestJS lifecycles, DI scopes, RabbitMQ broker, SQLite, and WebSocket gateway',
  })
  getArchitectureOverview() {
    const t0 = performance.now();
    const overview = {
      service: 'AstraTracker Scientific Backend (NestJS 11)',
      uptimeSeconds: this.lifecycleRegistry.getUptimeSeconds(),
      nodeVersion: process.version,
      memoryMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
      websocket: {
        namespace: '/telemetry',
        connectedClients: this.gateway.getConnectedClientCount(),
      },
      storage: this.storage.getStats(),
      broker: this.broker.getTopologyStatus(),
      diScopesLiveProof: {
        singletonControllerInstanceId:
          this.lifecycleRegistry.singletonInstanceId,
        requestScopedProviderId: this.requestContext.scopeInstanceId,
        transientProviderId: this.transientProvider.instanceId,
        explanation:
          'LifecycleRegistryService (Scope.DEFAULT) stays constant across all requests, while RequestTelemetryContext (Scope.REQUEST, which bubbles to this controller) and TransientTraceTokenProvider (Scope.TRANSIENT) allocate fresh instances per request.',
      },
      lifecycleHooks: this.lifecycleRegistry.getLifecycleTimeline(),
      recentPipelineTraces: this.lifecycleRegistry.getRecentRequestTraces(25),
      recentBrokerMessages: this.broker.getRecentMessages(25),
      brokerAuditHistory: this.storage.getRecentBrokerAudit(20),
    };
    this.requestContext.recordStep('assemble_diagnostics_overview', t0);
    return {
      ...overview,
      requestTrace: this.requestContext.getSummary(),
    };
  }

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'System health probe' })
  getHealth() {
    return {
      status: 'healthy',
      uptimeSeconds: this.lifecycleRegistry.getUptimeSeconds(),
      brokerMode: this.broker.getTopologyStatus().mode,
      satellitesCached: this.storage.getStats().satellitesCached,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('broker/publish')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @TrackMetric('diagnostics.broker_test_publish')
  @ApiOperation({
    summary:
      'Publish a custom message onto the RabbitMQ topic exchange (astratracker.events) to demonstrate live AMQP routing',
  })
  async publishBrokerMessage(@Body() dto: PublishTestBrokerMessageDto) {
    const t0 = performance.now();
    const envelope = await this.broker.publish(dto.routingKey, {
      ...(dto.payload ?? {}),
      triggeredBy: 'diagnostics-inspector',
      requestScopeId: this.requestContext.scopeInstanceId,
    });
    this.requestContext.recordStep('amqp_publish', t0, {
      routingKey: dto.routingKey,
      mode: envelope.mode,
    });
    return {
      envelope,
      requestTrace: this.requestContext.getSummary(),
    };
  }
}
