import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class ConjunctionScanDto {
  @ApiPropertyOptional({
    description: 'Lookahead window in minutes for conjunction screening',
    default: 90,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(360)
  lookaheadMinutes?: number = 90;

  @ApiPropertyOptional({
    description: 'Time step in seconds for propagation scan',
    default: 60,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(300)
  stepSeconds?: number = 60;

  @ApiPropertyOptional({
    description: 'Separation threshold in km to flag conjunction advisories',
    default: 300,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5000)
  thresholdKm?: number = 300;
}
