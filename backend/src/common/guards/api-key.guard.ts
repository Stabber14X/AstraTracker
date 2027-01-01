import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../constants/tokens';
import { AstraRequest } from '../middleware/request-context.middleware';

/**
 * NestJS Guard:
 * Executes after Middleware and before Interceptors/Pipes.
 * Allows read-only routes marked with @Public(), while enforcing X-API-Key
 * authentication on mutating/scientific-job endpoints.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const req = context.switchToHttp().getRequest<AstraRequest>();
    req.pipelineStages?.push('Guard:ApiKeyGuard');

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const expectedKey =
      this.configService.get<string>('ASTRATRACKER_API_KEY') ??
      'astra-science-dev-key';
    const providedKey =
      req.headers['x-api-key'] ?? req.query?.apiKey;

    if (providedKey !== expectedKey) {
      throw new UnauthorizedException(
        'Missing or invalid X-API-Key header for protected AstraTracker operation.',
      );
    }

    return true;
  }
}
