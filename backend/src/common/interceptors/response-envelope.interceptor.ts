import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { AstraRequest } from '../middleware/request-context.middleware';

export interface ScientificApiEnvelope<T> {
  ok: true;
  meta: {
    requestId: string;
    timestamp: string;
    processingTimeMs: number;
    pipeline: string[];
    apiVersion: string;
  };
  data: T;
}

/**
 * NestJS Response Transformation Interceptor:
 * Wraps JSON responses in a consistent scientific metadata envelope while bypassing
 * raw text/CSV/TLE export responses.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<AstraRequest>();
    const res = http.getResponse();

    req.pipelineStages?.push('Interceptor:ResponseEnvelope');

    return next.handle().pipe(
      map((data) => {
        const contentType = String(res.getHeader('Content-Type') ?? '');
        if (
          contentType.includes('text/csv') ||
          contentType.includes('text/plain') ||
          typeof data === 'string'
        ) {
          return data;
        }

        const startMs = req.requestStartMs ?? performance.now();
        const processingTimeMs = Number((performance.now() - startMs).toFixed(2));
        res.setHeader('X-Processing-Time-Ms', String(processingTimeMs));

        const envelope: ScientificApiEnvelope<unknown> = {
          ok: true,
          meta: {
            requestId: req.requestId ?? 'unknown',
            timestamp: new Date().toISOString(),
            processingTimeMs,
            pipeline: [...(req.pipelineStages ?? []), 'Handler:Completed'],
            apiVersion: 'v1',
          },
          data,
        };
        return envelope;
      }),
    );
  }
}
