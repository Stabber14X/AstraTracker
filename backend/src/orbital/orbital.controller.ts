import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { RabbitMqBrokerService } from '../broker/rabbitmq-broker.service';
import { RMQ_ROUTING_KEYS } from '../common/constants/tokens';
import {
  ObserverContext,
  ObserverLocationContext,
} from '../common/decorators/observer-context.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequestId } from '../common/decorators/request-id.decorator';
import { TrackMetric } from '../common/decorators/track-metric.decorator';
import { NoradIdPipe } from '../common/pipes/norad-id.pipe';
import { RequestTelemetryContext } from '../common/providers/request-telemetry-context.service';
import { ConjunctionScanDto } from './dto/conjunction-scan.dto';
import {
  CreateObserverDto,
  GroundTrackQueryDto,
  PassPredictionQueryDto,
  RegisterCustomTleDto,
  TrackedObjectFilterDto,
} from './dto/orbital-query.dto';
import { OrbitalService } from './orbital.service';

@ApiTags('Orbital Mechanics & SSA')
@Controller('orbital')
export class OrbitalController {
  constructor(
    private readonly orbitalService: OrbitalService,
    private readonly requestContext: RequestTelemetryContext,
    private readonly broker: RabbitMqBrokerService,
  ) {}

  @Public()
  @Get('satellites')
  @TrackMetric('orbital.live_ephemeris_snapshot')
  @ApiOperation({
    summary: 'Real-time SGP4 propagated positions for all tracked satellites',
  })
  getLiveSatellites(
    @Query() filter: TrackedObjectFilterDto,
    @RequestId() requestId: string,
  ) {
    const t0 = performance.now();
    const snapshot = this.orbitalService.getLiveSnapshot(filter);
    this.requestContext.recordStep('sgp4_batch_propagation', t0, {
      objects: snapshot.totalTracked,
      category: filter.category,
    });

    return {
      ...snapshot,
      requestTrace: this.requestContext.getSummary(),
      requestId,
    };
  }

  @Public()
  @Get('satellites/:noradId')
  @TrackMetric('orbital.satellite_detail')
  @ApiParam({ name: 'noradId', example: 25544 })
  @ApiOperation({
    summary:
      'Full Keplerian elements, ground track, RF Doppler look-angles, and ISS live verification',
  })
  async getSatelliteDetail(
    @Param('noradId', NoradIdPipe) noradId: number,
    @ObserverContext() observer: ObserverLocationContext,
  ) {
    const t0 = performance.now();
    const detail = await this.orbitalService.getSatelliteDetail(
      noradId,
      observer,
    );
    this.requestContext.recordStep('sgp4_detail_and_groundtrack', t0, {
      noradId,
      observer: observer.name,
    });

    return {
      ...detail,
      observer,
      requestTrace: this.requestContext.getSummary(),
    };
  }

  @Public()
  @Get('satellites/:noradId/ground-track')
  @TrackMetric('orbital.ground_track')
  @ApiOperation({ summary: 'Compute past & future orbital ground track' })
  getGroundTrack(
    @Param('noradId', NoradIdPipe) noradId: number,
    @Query() query: GroundTrackQueryDto,
  ) {
    const t0 = performance.now();
    const track = this.orbitalService.getGroundTrack(
      noradId,
      query.pastMinutes,
      query.futureMinutes,
      query.stepSeconds,
    );
    this.requestContext.recordStep('sgp4_ground_track', t0, {
      points: track.points.length,
    });
    return track;
  }

  @Public()
  @Get('satellites/:noradId/passes')
  @TrackMetric('orbital.pass_prediction')
  @ApiOperation({
    summary:
      'Predict upcoming AOS/TCA/LOS satellite passes & optical visibility over a ground station',
  })
  async predictPasses(
    @Param('noradId', NoradIdPipe) noradId: number,
    @Query() query: PassPredictionQueryDto,
  ) {
    const t0 = performance.now();
    const result = this.orbitalService.predictPasses(
      noradId,
      query.lat,
      query.lon,
      query.altKm,
      query.hours,
      query.minElevationDeg,
    );
    this.requestContext.recordStep('sgp4_pass_search', t0, {
      noradId,
      passesFound: result.passes.length,
      hours: query.hours,
    });

    await this.broker.publish(RMQ_ROUTING_KEYS.PASS_PREDICTION_JOB, {
      noradId,
      satelliteName: result.satelliteName,
      observer: result.observer,
      passesFound: result.passes.length,
      requestScopeId: this.requestContext.scopeInstanceId,
    });

    return {
      ...result,
      requestTrace: this.requestContext.getSummary(),
    };
  }

  @Public()
  @Get('conjunctions')
  @TrackMetric('ssa.conjunctions_latest')
  @ApiOperation({
    summary: 'Latest 3D ECI pairwise conjunction screening report & alert history',
  })
  getConjunctions() {
    return {
      report: this.orbitalService.getLatestConjunctionReport(),
      history: this.orbitalService.getHistoricalConjunctionAlerts(25),
    };
  }

  @Post('conjunctions/scan')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @TrackMetric('ssa.conjunctions_scan_ondemand')
  @ApiOperation({
    summary:
      'Trigger on-demand 3D ECI close-approach conjunction scan (Protected by ApiKeyGuard)',
  })
  runConjunctionScan(@Body() dto: ConjunctionScanDto) {
    const t0 = performance.now();
    const report = this.orbitalService.runConjunctionScan(
      dto.lookaheadMinutes,
      dto.stepSeconds,
      dto.thresholdKm,
    );
    this.requestContext.recordStep('eci_conjunction_screening', t0, {
      pairsEvaluated: report.pairsEvaluated,
      flagged: report.flaggedConjunctions.length,
    });
    return {
      report,
      requestTrace: this.requestContext.getSummary(),
    };
  }

  @Post('sync')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @TrackMetric('orbital.tle_sync')
  @ApiOperation({
    summary: 'Force immediate live TLE refresh from CelesTrak (Protected)',
  })
  async syncCatalog() {
    const t0 = performance.now();
    const res = await this.orbitalService.syncLiveTleCatalog();
    this.requestContext.recordStep('celestrak_live_tle_sync', t0, res);
    return res;
  }

  @Post('satellites/custom')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @TrackMetric('orbital.register_custom_tle')
  @ApiOperation({ summary: 'Register a custom NORAD TLE into SQLite catalog' })
  registerCustomTle(@Body() dto: RegisterCustomTleDto) {
    return this.orbitalService.registerCustomTle(dto);
  }

  @Public()
  @Get('observers')
  @ApiOperation({ summary: 'List stored ground observer stations' })
  getObservers() {
    return this.orbitalService.getObservers();
  }

  @Post('observers')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @ApiOperation({ summary: 'Add a custom ground observer station' })
  createObserver(@Body() dto: CreateObserverDto) {
    return this.orbitalService.createObserver(dto);
  }

  @Delete('observers/:id')
  @ApiSecurity('api-key')
  @ApiHeader({ name: 'X-API-Key', required: true })
  @ApiOperation({ summary: 'Remove a ground observer station' })
  deleteObserver(@Param('id') id: string) {
    return this.orbitalService.deleteObserver(id);
  }

  @Public()
  @Get('export/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="astratracker-ephemeris.csv"')
  @ApiOperation({ summary: 'Export live SGP4 orbital ephemeris snapshot as CSV' })
  exportCsv(@Query() filter: TrackedObjectFilterDto): string {
    return this.orbitalService.exportEphemerisCsv(filter);
  }

  @Public()
  @Get('export/tle')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="astratracker-catalog.tle"')
  @ApiOperation({ summary: 'Export active NORAD Two-Line Element catalog (.tle)' })
  exportTle(): string {
    return this.orbitalService.exportCatalogTle();
  }
}
