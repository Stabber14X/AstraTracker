import { Controller, Logger } from '@nestjs/common';
import {
  Ctx,
  EventPattern,
  MessagePattern,
  Payload,
  RmqContext,
} from '@nestjs/microservices';
import { RMQ_ROUTING_KEYS } from '../common/constants/tokens';
import { RabbitMqBrokerService } from './rabbitmq-broker.service';

/**
 * NestJS Microservice Controller demonstrating `@EventPattern` and `@MessagePattern`
 * handlers for hybrid HTTP + RabbitMQ deployments.
 */
@Controller()
export class RabbitMqConsumerController {
  private readonly logger = new Logger(RabbitMqConsumerController.name);

  constructor(private readonly broker: RabbitMqBrokerService) {}

  @EventPattern(RMQ_ROUTING_KEYS.CONJUNCTION_ALERT)
  handleConjunctionEvent(
    @Payload() data: Record<string, unknown>,
    @Ctx() context?: RmqContext,
  ): void {
    this.logger.log(
      `[RMQ @EventPattern] Conjunction alert received: ${JSON.stringify(data).slice(0, 140)}`,
    );
    this.ackIfRmq(context);
  }

  @EventPattern(RMQ_ROUTING_KEYS.SPACE_WEATHER_ALERT)
  handleSpaceWeatherEvent(
    @Payload() data: Record<string, unknown>,
    @Ctx() context?: RmqContext,
  ): void {
    this.logger.log(
      `[RMQ @EventPattern] Space Weather alert received: ${JSON.stringify(data).slice(0, 140)}`,
    );
    this.ackIfRmq(context);
  }

  @MessagePattern(RMQ_ROUTING_KEYS.PASS_PREDICTION_JOB)
  handlePassPredictionRpc(
    @Payload() data: Record<string, unknown>,
    @Ctx() context?: RmqContext,
  ) {
    this.ackIfRmq(context);
    return {
      accepted: true,
      worker: 'astratracker-rmq-rpc',
      brokerStatus: this.broker.getTopologyStatus().mode,
      receivedAt: new Date().toISOString(),
      jobEcho: data,
    };
  }

  private ackIfRmq(context?: RmqContext): void {
    try {
      const channel = context?.getChannelRef?.();
      const originalMsg = context?.getMessage?.();
      if (channel && originalMsg) {
        channel.ack(originalMsg);
      }
    } catch {
      // Non-RMQ invocation
    }
  }
}
