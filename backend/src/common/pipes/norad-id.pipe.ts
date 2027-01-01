import { Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

/**
 * Validates and parses a NORAD Satellite Catalog Number (1 to 999999999).
 */
@Injectable()
export class NoradIdPipe implements PipeTransform<string | number, number> {
  transform(value: string | number): number {
    const trimmed = String(value).trim();
    if (!/^\d{1,9}$/.test(trimmed)) {
      throw new BadRequestException(
        `Invalid NORAD Catalog ID "${value}". Must be a 1-to-9 digit positive integer (e.g., 25544 for ISS).`,
      );
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new BadRequestException(`NORAD Catalog ID must be > 0.`);
    }
    return parsed;
  }
}
