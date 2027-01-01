import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class TrackedObjectFilterDto {
  @ApiPropertyOptional({
    description: 'Filter by satellite category',
    enum: ['all', 'stations', 'science', 'weather', 'gnss', 'comms', 'custom'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'stations', 'science', 'weather', 'gnss', 'comms', 'custom'])
  category?: string = 'all';

  @ApiPropertyOptional({
    description: 'Search by satellite name or NORAD ID substring',
    example: 'ISS',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Observer latitude in degrees for live look-angles',
    example: 35.4267,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({
    description: 'Observer longitude in degrees for live look-angles',
    example: -116.89,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lon?: number;

  @ApiPropertyOptional({
    description: 'Observer altitude in km above WGS-84 ellipsoid',
    example: 1.031,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-0.5)
  @Max(50)
  altKm?: number;
}

export class PassPredictionQueryDto {
  @ApiProperty({
    description: 'Observer latitude in degrees (-90 to 90)',
    example: 35.4267,
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({
    description: 'Observer longitude in degrees (-180 to 180)',
    example: -116.89,
  })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lon!: number;

  @ApiPropertyOptional({
    description: 'Observer altitude in km',
    default: 0.5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-0.5)
  @Max(50)
  altKm?: number = 0.5;

  @ApiPropertyOptional({
    description: 'Lookahead hours for pass search (1 to 72)',
    default: 24,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(72)
  hours?: number = 24;

  @ApiPropertyOptional({
    description: 'Minimum elevation angle in degrees (0 to 85)',
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(85)
  minElevationDeg?: number = 10;
}

export class GroundTrackQueryDto {
  @ApiPropertyOptional({
    description: 'Minutes in the past to propagate',
    default: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(180)
  pastMinutes?: number = 30;

  @ApiPropertyOptional({
    description: 'Minutes in the future to propagate',
    default: 95,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(360)
  futureMinutes?: number = 95;

  @ApiPropertyOptional({
    description: 'Propagation step in seconds (15 to 300)',
    default: 60,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(300)
  stepSeconds?: number = 60;
}

export class CreateObserverDto {
  @ApiProperty({ example: 'Karachi Coastal Tracking Station' })
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiProperty({ example: 24.8607 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitudeDeg!: number;

  @ApiProperty({ example: 67.0011 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitudeDeg!: number;

  @ApiPropertyOptional({ example: 0.01, default: 0.05 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-0.5)
  @Max(50)
  altitudeKm?: number = 0.05;

  @ApiPropertyOptional({ example: 'Custom scientific RF/optical ground station' })
  @IsOptional()
  @IsString()
  @Length(0, 200)
  description?: string = 'Custom ground observer station';
}

export class RegisterCustomTleDto {
  @ApiProperty({ example: 25544 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999999999)
  noradId!: number;

  @ApiProperty({ example: 'CUSTOM-SAT-1' })
  @IsString()
  @Length(2, 60)
  name!: string;

  @ApiPropertyOptional({
    enum: ['stations', 'science', 'weather', 'gnss', 'comms', 'custom'],
    default: 'custom',
  })
  @IsOptional()
  @IsIn(['stations', 'science', 'weather', 'gnss', 'comms', 'custom'])
  category?: string = 'custom';

  @ApiProperty({
    description: 'Standard NORAD Two-Line Element Line 1 (starts with "1 ")',
  })
  @IsString()
  @Matches(/^1\s+\d+/, { message: 'tleLine1 must be a valid NORAD TLE Line 1 starting with "1 "' })
  tleLine1!: string;

  @ApiProperty({
    description: 'Standard NORAD Two-Line Element Line 2 (starts with "2 ")',
  })
  @IsString()
  @Matches(/^2\s+\d+/, { message: 'tleLine2 must be a valid NORAD TLE Line 2 starting with "2 "' })
  tleLine2!: string;
}
