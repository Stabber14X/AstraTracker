import {
  Injectable,
  Logger,
  OnModuleInit,
  OnApplicationBootstrap,
  OnModuleDestroy,
  BeforeApplicationShutdown,
  OnApplicationShutdown,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DOMAIN_EVENTS } from '../constants/tokens';

export type LifecycleHookName =
  | 'OnModuleInit'
  | 'OnApplicationBootstrap'
  | 'OnModuleDestroy'
  | 'BeforeApplicationShutdown'
  | 'OnApplicationShutdown';

export interface LifecycleRecord {
  id: number;
  hook: LifecycleHookName;
  component: string;
  detail: string;
  timestamp: string;
  uptimeMs: number;
}

export interface RequestPipelineTrace {
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  metric?: string;
  guardPassed: boolean;
  stages: string[];
  timestamp: string;
}

/**
 * Central registry that captures ALL NestJS lifecycle hooks across modules & providers,
 * plus live HTTP request pipeline execution traces (Middleware -> Guard -> Pipe -> Interceptor -> Handler).
 * Exposes this telemetry to the Supervisor Architecture Inspector in the Next.js UI.
 */
@Injectable()
export class LifecycleRegistryService
  implements
    OnModuleInit,
    OnApplicationBootstrap,
    OnModuleDestroy,
    BeforeApplicationShutdown,
    OnApplicationShutdown
{
  private readonly logger = new Logger(LifecycleRegistryService.name);
  readonly singletonInstanceId = `sgl_${Math.random().toString(36).slice(2, 10)}`;
  private readonly startedAt = Date.now();
  private readonly events: LifecycleRecord[] = [];
  private readonly requestTraces: RequestPipelineTrace[] = [];
  private sequence = 0;

  constructor(private readonly eventEmitter: EventEmitter2) {}

  recordHook(hook: LifecycleHookName, component: string, detail: string): void {
    const entry: LifecycleRecord = {
      id: ++this.sequence,
      hook,
      component,
      detail,
      timestamp: new Date().toISOString(),
      uptimeMs: Date.now() - this.startedAt,
    };
    this.events.push(entry);
    if (this.events.length > 200) {
      this.events.shift();
    }
    this.logger.log(`[${hook}] ${component} — ${detail}`);
    this.eventEmitter.emit(DOMAIN_EVENTS.LIFECYCLE_RECORDED, entry);
  }

  recordRequestTrace(trace: RequestPipelineTrace): void {
    this.requestTraces.unshift(trace);
    if (this.requestTraces.length > 100) {
      this.requestTraces.pop();
    }
    this.eventEmitter.emit(DOMAIN_EVENTS.PIPELINE_TRACE, trace);
  }

  getLifecycleTimeline(): LifecycleRecord[] {
    return [...this.events];
  }

  getRecentRequestTraces(limit = 30): RequestPipelineTrace[] {
    return this.requestTraces.slice(0, limit);
  }

  getUptimeSeconds(): number {
    return Math.floor((Date.now() - this.startedAt) / 1000);
  }

  onModuleInit(): void {
    this.recordHook(
      'OnModuleInit',
      'LifecycleRegistryService',
      'Initialized NestJS Lifecycle & Pipeline Telemetry Registry',
    );
  }

  onApplicationBootstrap(): void {
    this.recordHook(
      'OnApplicationBootstrap',
      'LifecycleRegistryService',
      'All NestJS modules bootstrapped and ready to serve orbital telemetry',
    );
  }

  onModuleDestroy(): void {
    this.recordHook(
      'OnModuleDestroy',
      'LifecycleRegistryService',
      'Tearing down lifecycle registry listeners',
    );
  }

  beforeApplicationShutdown(signal?: string): void {
    this.recordHook(
      'BeforeApplicationShutdown',
      'LifecycleRegistryService',
      `Graceful shutdown initiated (signal: ${signal ?? 'manual'})`,
    );
  }

  onApplicationShutdown(signal?: string): void {
    this.recordHook(
      'OnApplicationShutdown',
      'LifecycleRegistryService',
      `Application shutdown finalized (signal: ${signal ?? 'manual'})`,
    );
  }
}
