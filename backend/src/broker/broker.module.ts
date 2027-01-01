import { DynamicModule, Global, Module } from '@nestjs/common';
import { BROKER_MODULE_OPTIONS } from '../common/constants/tokens';
import { BrokerModuleOptions } from './broker.interfaces';
import { RabbitMqBrokerService } from './rabbitmq-broker.service';
import { RabbitMqConsumerController } from './rabbitmq-consumer.controller';

export interface BrokerAsyncModuleOptions {
  imports?: any[];
  inject?: any[];
  useFactory: (
    ...args: any[]
  ) => Promise<BrokerModuleOptions> | BrokerModuleOptions;
}

/**
 * NestJS Dynamic Module (`BrokerModule.forRootAsync`) showcasing asynchronous
 * configuration injection for RabbitMQ AMQP messaging.
 */
@Global()
@Module({})
export class BrokerModule {
  static forRootAsync(options: BrokerAsyncModuleOptions): DynamicModule {
    return {
      module: BrokerModule,
      imports: options.imports ?? [],
      controllers: [RabbitMqConsumerController],
      providers: [
        {
          provide: BROKER_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        RabbitMqBrokerService,
      ],
      exports: [RabbitMqBrokerService, BROKER_MODULE_OPTIONS],
    };
  }
}
