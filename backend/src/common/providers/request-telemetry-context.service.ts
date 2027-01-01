import { Inject, Injectable, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { v4 as uuidv4 } from 'uuid';
import { TransientTraceTokenProvider } from './correlation-id.provider';

export interface ComputationStep {
  step: string;
  durationMs: number;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

/**
 * Demonstrates NestJS REQUEST-SCOPED provider (`Scope.REQUEST`):
 * A fresh instance is created per incoming HTTP request and automatically garbage-collected
 * once the response completes. It tracks scientific computation stages, external API calls,
 * and exposes per-request telemetry headers.
 */
@Injectable({ scope: Scope.REQUEST })
export class RequestTelemetryContext {
  readonly scopeInstanceId: string = `reqscope_${uuidv4().slice(0, 8)}`;
  readonly createdAtMs: number = performance.now();
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly steps: ComputationStep[] = [];

  constructor(
    @Inject(REQUEST) private readonly request: Record<string, any>,
    private readonly transientToken: TransientTraceTokenProvider,
  ) {
    this.requestId =
      request?.requestId ??
      request?.headers?.['x-request-id'] ??
      `req_${uuidv4().slice(0, 8)}`;
    this.method = request?.method ?? 'INTERNAL';
    this.path = request?.originalUrl ?? request?.url ?? '/';
  }

  recordStep(step: string, startMs: number, metadata?: Record<string, unknown>): void {
    const durationMs = Number((performance.now() - startMs).toFixed(3));
    this.steps.push({
      step,
      durationMs,
      metadata,
      timestamp: new Date().toISOString(),
    });
  }

  getSummary() {
    return {
      requestId: this.requestId,
      requestScopeInstanceId: this.scopeInstanceId,
      transientInstanceId: this.transientToken.instanceId,
      method: this.method,
      path: this.path,
      elapsedMs: Number((performance.now() - this.createdAtMs).toFixed(3)),
      stepCount: this.steps.length,
      steps: this.steps,
    };
  }
}
