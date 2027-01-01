import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

export class NeoQueryDto {
  @ApiPropertyOptional({
    description: 'Start date (YYYY-MM-DD). Defaults to today UTC.',
    example: '2026-01-01',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must match YYYY-MM-DD format',
  })
  startDate?: string;

  @ApiPropertyOptional({
    description: 'Number of days to query (1 to 7, NASA NeoWs limit)',
    default: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  days?: number = 5;
}

export class SpaceWeatherQueryDto {
  @ApiPropertyOptional({
    description: 'Lookback days for NASA DONKI Solar Flares, CMEs, and Geomagnetic Storms (1 to 30)',
    default: 14,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  lookbackDays?: number = 14;
}
