import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { TrackMetric } from '../common/decorators/track-metric.decorator';
import { RequestTelemetryContext } from '../common/providers/request-telemetry-context.service';
import { NeoQueryDto, SpaceWeatherQueryDto } from './dto/nasa-query.dto';
import { NasaService } from './nasa.service';

@ApiTags('NASA Open APIs (NeoWs & DONKI)')
@Controller('nasa')
export class NasaController {
  constructor(
    private readonly nasaService: NasaService,
    private readonly requestContext: RequestTelemetryContext,
  ) {}

  @Public()
  @Get('neo')
  @TrackMetric('nasa.neows_asteroid_feed')
  @ApiOperation({
    summary:
      'Live NASA Near-Earth Object (NeoWs) feed with kinetic energy (MT TNT) and hazard scoring',
  })
  async getNeoFeed(@Query() query: NeoQueryDto) {
    const t0 = performance.now();
    const report = await this.nasaService.getNeoFeed(
      query.startDate,
      query.days,
    );
    this.requestContext.recordStep('nasa_neows_fetch_and_physics', t0, {
      objects: report.totalCount,
      liveApiUsed: report.liveApiUsed,
    });
    return {
      ...report,
      requestTrace: this.requestContext.getSummary(),
    };
  }

  @Public()
  @Get('space-weather')
  @TrackMetric('nasa.donki_space_weather')
  @ApiOperation({
    summary:
      'Live NASA DONKI Solar Flares, CMEs, Geomagnetic Storms (Kp), and LEO Atmospheric Drag Advisory',
  })
  async getSpaceWeather(@Query() query: SpaceWeatherQueryDto) {
    const t0 = performance.now();
    const report = await this.nasaService.getSpaceWeather(query.lookbackDays);
    this.requestContext.recordStep('nasa_donki_fetch_and_drag_model', t0, {
      maxKp: report.maxKpIndex,
      dragAdvisory: report.leoAtmosphericDragAdvisory,
    });
    return {
      ...report,
      requestTrace: this.requestContext.getSummary(),
    };
  }
}
