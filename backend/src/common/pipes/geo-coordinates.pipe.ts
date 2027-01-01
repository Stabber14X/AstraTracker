import { Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

export interface ValidatedGeoCoordinates {
  lat: number;
  lon: number;
  altKm: number;
}

/**
 * Custom Validation Pipe for geodetic observer coordinates.
 */
@Injectable()
export class GeoCoordinatesPipe
  implements PipeTransform<Record<string, unknown>, ValidatedGeoCoordinates>
{
  transform(value: Record<string, unknown>): ValidatedGeoCoordinates {
    const lat = Number(value?.lat ?? 35.4267);
    const lon = Number(value?.lon ?? -116.89);
    const altKm = Number(value?.altKm ?? 0.5);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw new BadRequestException(
        `Latitude must be between -90 and 90 degrees (received ${value?.lat}).`,
      );
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      throw new BadRequestException(
        `Longitude must be between -180 and 180 degrees (received ${value?.lon}).`,
      );
    }
    if (!Number.isFinite(altKm) || altKm < -0.5 || altKm > 50) {
      throw new BadRequestException(
        `Observer altitude must be between -0.5 km and 50 km (received ${value?.altKm}).`,
      );
    }

    return { lat, lon, altKm };
  }
}
