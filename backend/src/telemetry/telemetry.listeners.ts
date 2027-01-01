import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RabbitMqBrokerService } from '../broker/rabbitmq-broker.service';
import {
  DOMAIN_EVENTS,
  RMQ_ROUTING_KEYS,
} from '../common/constants/tokens';
import { TelemetryGateway } from './telemetry.gateway';

/**
 * Event-Driven NestJS Listener Layer (`@OnEvent`).
 * Decouples scientific domain services from RabbitMQ publishing and WebSocket broadcasting.
 */
@Injectable()
export class TelemetryListeners {
  private readonly logger = new Logger(TelemetryListeners.name);

  constructor(
    private readonly broker: RabbitMqBrokerService,
    private readonly gateway: TelemetryGateway,
  ) {}

  @OnEvent(DOMAIN_EVENTS.TELEMETRY_TICK)
  async onTelemetryTick(snapshot: Record<string, unknown>): Promise<void> {
    this.gateway.broadcast('orbital:snapshot', snapshot);
    await this.broker.publish(RMQ_ROUTING_KEYS.ORBITAL_TELEMETRY, {
      timestamp: snapshot.timestamp,
      totalTracked: snapshot.totalTracked,
      solarSubpoint: snapshot.solarSubpoint,
    });
  }

  @OnEvent(DOMAIN_EVENTS.CONJUNCTION_ALERT)
  async onConjunctionAlert(alert: Record<string, unknown>): Promise<void> {
    this.gateway.broadcast('ssa:conjunction_alert', alert);
    await this.broker.publish(RMQ_ROUTING_KEYS.CONJUNCTION_ALERT, alert);
  }

  @OnEvent(DOMAIN_EVENTS.SPACE_WEATHER_ALERT)
  async onSpaceWeatherAlert(payload: Record<string, unknown>): Promise<void> {
    this.gateway.broadcast('nasa:space_weather_alert', payload);
    await this.broker.publish(RMQ_ROUTING_KEYS.SPACE_WEATHER_ALERT, payload);
  }

  @OnEvent(DOMAIN_EVENTS.NEO_HAZARD_DETECTED)
  async onNeoHazard(payload: Record<string, unknown>): Promise<void> {
    this.gateway.broadcast('nasa:neo_hazard', payload);
    await this.broker.publish(RMQ_ROUTING_KEYS.NEO_HAZARD, payload);
  }

  @OnEvent(DOMAIN_EVENTS.TLE_SYNCED)
  async onTleSynced(payload: Record<string, unknown>): Promise<void> {
    this.gateway.broadcast('orbital:tle_synced', payload);
    await this.broker.publish(RMQ_ROUTING_KEYS.TLE_REFRESHED, payload);
  }

  @OnEvent(DOMAIN_EVENTS.BROKER_MESSAGE)
  onBrokerMessage(envelope: Record<string, unknown>): void {
    this.gateway.broadcast('diagnostics:broker_message', envelope);
  }

  @OnEvent(DOMAIN_EVENTS.PIPELINE_TRACE)
  onPipelineTrace(trace: Record<string, unknown>): void {
    this.gateway.broadcast('diagnostics:pipeline_trace', trace);
  }

  @OnEvent(DOMAIN_EVENTS.LIFECYCLE_RECORDED)
  onLifecycleEvent(record: Record<string, unknown>): void {
    this.logger.verbose(`Lifecycle event emitted: ${record.hook}`);
    this.gateway.broadcast('diagnostics:lifecycle', record);
  }
}
