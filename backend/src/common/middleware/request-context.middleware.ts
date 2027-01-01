import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export interface AstraRequest extends Request {
  requestId?: string;
  requestStartMs?: number;
  pipelineStages?: string[];
}

/**
 * NestJS Request Middleware:
 * Runs FIRST in the request lifecycle before Guards, Interceptors, Pipes, and Controllers.
 * Injects correlation/request IDs and initializes pipeline stage tracking.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: AstraRequest, res: Response, next: NextFunction): void {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim()
        : `ast_${uuidv4().slice(0, 12)}`;

    req.requestId = requestId;
    req.requestStartMs = performance.now();
    req.pipelineStages = ['Middleware:RequestContext'];

    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Powered-By', 'AstraTracker-NestJS-SDA');
    next();
  }
}
