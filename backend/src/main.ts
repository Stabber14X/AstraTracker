import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('AstraTrackerBootstrap');
  const app = await NestFactory.create(AppModule);

  // Enable full NestJS graceful shutdown lifecycle hooks (OnModuleDestroy, BeforeApplicationShutdown, OnApplicationShutdown)
  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1');

  const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN === '*'
      ? true
      : process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-Processing-Time-Ms'],
  });

  // Strict global DTO validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Interactive Swagger / OpenAPI Scientific API Docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('AstraTracker Scientific Orbital & SSA API')
    .setDescription(
      'Real-time Space Domain Awareness (SGP4/SDP4 orbital propagation, pass prediction, RF Doppler shift, 3D ECI conjunction screening), NASA NeoWs & DONKI space weather integration, RabbitMQ AMQP messaging, and full NestJS lifecycle & DI observability.',
    )
    .setVersion('1.0.0')
    .addApiKey(
      { type: 'apiKey', name: 'X-API-Key', in: 'header' },
      'api-key',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  logger.log(`AstraTracker NestJS API listening on http://localhost:${port}/api/v1`);
  logger.log(`Swagger OpenAPI Docs available at http://localhost:${port}/api/docs`);
  logger.log(`Socket.IO Telemetry Gateway listening at ws://localhost:${port}/telemetry`);
}

bootstrap();
