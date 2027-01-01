import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { AstraRequest } from '../middleware/request-context.middleware';

/**
 * Global NestJS Exception Filter:
 * Produces structured RFC-7807 inspired error payloads with request correlation IDs
 * and pipeline execution stages for observability.
 */
@Catch()
export class ScientificExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ScientificExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      this.logger.error('Non-HTTP exception caught', exception as Error);
      return;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<AstraRequest>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttp ? exception.getResponse() : null;
    const message =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'message' in exceptionResponse
        ? (exceptionResponse as { message: unknown }).message
        : exception instanceof Error
          ? exception.message
          : 'Unexpected internal scientific engine error';

    if (status >= 500) {
      this.logger.error(
        `[${request.requestId}] ${request.method} ${request.originalUrl} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      ok: false,
      error: {
        statusCode: status,
        code: isHttp ? exception.name : 'InternalServerError',
        message,
        path: request.originalUrl,
        method: request.method,
        requestId: request.requestId ?? 'unknown',
        pipeline: request.pipelineStages ?? [],
        timestamp: new Date().toISOString(),
      },
    });
  }
}
