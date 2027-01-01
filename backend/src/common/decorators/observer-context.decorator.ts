import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface ObserverLocationContext {
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  name: string;
}

/**
 * Custom parameter decorator that extracts observer coordinates from headers or query parameters,
 * defaulting to NASA Goldstone Deep Space Communications Complex if omitted.
 */
export const ObserverContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ObserverLocationContext => {
    const req = ctx.switchToHttp().getRequest();
    const lat = Number(req.query?.lat ?? req.headers['x-observer-lat'] ?? 35.4267);
    const lon = Number(req.query?.lon ?? req.headers['x-observer-lon'] ?? -116.89);
    const altKm = Number(req.query?.altKm ?? req.headers['x-observer-alt-km'] ?? 1.031);
    const name = String(
      req.query?.stationName ?? req.headers['x-observer-name'] ?? 'Goldstone DSN',
    );

    return {
      latitudeDeg: Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : 35.4267,
      longitudeDeg: Number.isFinite(lon) ? Math.max(-180, Math.min(180, lon)) : -116.89,
      altitudeKm: Number.isFinite(altKm) ? Math.max(-0.5, Math.min(100, altKm)) : 1.031,
      name,
    };
  },
);
