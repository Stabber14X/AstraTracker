import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { TRACK_METRIC_KEY } from '../constants/tokens';
import { LifecycleRegistryService } from '../lifecycle/lifecycle-registry.service';
import { AstraRequest } from '../middleware/request-context.middleware';

/**
 * NestJS Interceptor (Pre & Post Handler):
 * Captures end-to-end execution duration, handler metadata (@TrackMetric),
 * and publishes live Request Pipeline traces to LifecycleRegistryService.
 */
@Injectable()
export class TelemetryLoggingInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly lifecycleRegistry: LifecycleRegistryService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<AstraRequest>();
    const res = http.getResponse();
    const metric = this.reflector.get<string>(
      TRACK_METRIC_KEY,
      context.getHandler(),
    );

    req.pipelineStages?.push('Interceptor:TelemetryLogging(pre)');
    const startMs = req.requestStartMs ?? performance.now();

    return next.handle().pipe(
      tap({
        next: () => {
          req.pipelineStages?.push('Interceptor:TelemetryLogging(post)');
          const durationMs = Number((performance.now() - startMs).toFixed(2));
          if (!req.originalUrl.includes('/diagnostics/traces')) {
            this.lifecycleRegistry.recordRequestTrace({
              requestId: req.requestId ?? 'unknown',
              method: req.method,
              path: req.originalUrl,
              statusCode: res.statusCode ?? 200,
              durationMs,
              metric,
              guardPassed: true,
              stages: [...(req.pipelineStages ?? [])],
              timestamp: new Date().toISOString(),
            });
          }
        },
        error: (err) => {
          req.pipelineStages?.push('Filter:ScientificException');
          const durationMs = Number((performance.now() - startMs).toFixed(2));
          this.lifecycleRegistry.recordRequestTrace({
            requestId: req.requestId ?? 'unknown',
            method: req.method,
            path: req.originalUrl,
            statusCode: err?.status ?? 500,
            durationMs,
            metric,
            guardPassed: err?.status !== 401 && err?.status !== 403,
            stages: [...(req.pipelineStages ?? [])],
            timestamp: new Date().toISOString(),
          });
        },
      }),
    );
  }
}
