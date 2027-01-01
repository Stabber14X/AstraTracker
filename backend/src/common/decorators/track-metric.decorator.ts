import { SetMetadata } from '@nestjs/common';
import { TRACK_METRIC_KEY } from '../constants/tokens';

/**
 * Attaches a scientific metric label to an endpoint for the TelemetryLoggingInterceptor.
 */
export const TrackMetric = (metricName: string) =>
  SetMetadata(TRACK_METRIC_KEY, metricName);
