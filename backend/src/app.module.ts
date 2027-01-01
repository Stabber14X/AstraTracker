import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BrokerModule } from './broker/broker.module';
import { ScientificExceptionFilter } from './common/filters/scientific-exception.filter';
import { ApiKeyGuard } from './common/guards/api-key.guard';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { TelemetryLoggingInterceptor } from './common/interceptors/telemetry-logging.interceptor';
import { LifecycleModule } from './common/lifecycle/lifecycle.module';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { DiagnosticsModule } from './diagnostics/diagnostics.module';
import { NasaModule } from './nasa/nasa.module';
import { OrbitalModule } from './orbital/orbital.module';
import { StorageModule } from './storage/storage.module';
import { TelemetryModule } from './telemetry/telemetry.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 180,
      },
    ]),
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 30,
    }),
    ScheduleModule.forRoot(),
    LifecycleModule,
    StorageModule,
    BrokerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        enabled: config.get<string>('RABBITMQ_ENABLED', 'true') === 'true',
        url: config.get<string>(
          'RABBITMQ_URL',
          'amqp://astra:astra_secret@localhost:5672',
        ),
        exchange: config.get<string>('RABBITMQ_EXCHANGE', 'astratracker.events'),
        deadLetterExchange: 'astratracker.dlx',
        queues: {
          telemetry: config.get<string>(
            'RABBITMQ_QUEUE_TELEMETRY',
            'astratracker.telemetry',
          ),
          alerts: config.get<string>(
            'RABBITMQ_QUEUE_ALERTS',
            'astratracker.alerts',
          ),
          jobs: 'astratracker.jobs',
        },
      }),
    }),
    OrbitalModule.forRoot({
      autoSyncOnBootstrap: true,
      defaultConjunctionThresholdKm: 300,
    }),
    NasaModule,
    TelemetryModule,
    DiagnosticsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ApiKeyGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TelemetryLoggingInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: ScientificExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
