import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Extracts the correlation/request ID injected by RequestContextMiddleware.
 */
export const RequestId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest();
    return req.requestId ?? req.headers['x-request-id'] ?? 'unknown';
  },
);
