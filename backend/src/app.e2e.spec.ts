import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from './app.module';
import { LifecycleRegistryService } from './common/lifecycle/lifecycle-registry.service';

describe('AstraTracker NestJS Pipeline & Integration Tests', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.RABBITMQ_ENABLED = 'false';
    process.env.SQLITE_DB_PATH = './data/astratracker-test.sqlite';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.enableShutdownHooks();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('records OnModuleInit and OnApplicationBootstrap lifecycle hooks', () => {
    const registry = app.get(LifecycleRegistryService);
    const hooks = registry.getLifecycleTimeline().map((h) => h.hook);
    expect(hooks).toContain('OnModuleInit');
    expect(hooks).toContain('OnApplicationBootstrap');
  });

  it('wraps responses with ScientificApiEnvelope & X-Request-Id middleware header', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/diagnostics/health')
      .expect(200);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.ok).toBe(true);
    expect(res.body.meta.pipeline).toContain('Middleware:RequestContext');
    expect(res.body.meta.pipeline).toContain('Guard:ApiKeyGuard');
    expect(res.body.data.status).toBe('healthy');
  });

  it('proves Request-Scoped and Transient DI instances differ across HTTP requests while Singleton persists', async () => {
    const r1 = await request(app.getHttpServer())
      .get('/api/v1/diagnostics/overview')
      .expect(200);
    const r2 = await request(app.getHttpServer())
      .get('/api/v1/diagnostics/overview')
      .expect(200);

    const p1 = r1.body.data.diScopesLiveProof;
    const p2 = r2.body.data.diScopesLiveProof;

    expect(p1.singletonControllerInstanceId).toBe(
      p2.singletonControllerInstanceId,
    );
    expect(p1.requestScopedProviderId).not.toBe(p2.requestScopedProviderId);
    expect(p1.transientProviderId).not.toBe(p2.transientProviderId);
  });

  it('enforces ApiKeyGuard on protected routes and accepts valid X-API-Key', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/diagnostics/broker/publish')
      .send({ routingKey: 'alerts.test', payload: { ok: true } })
      .expect(401);

    const okRes = await request(app.getHttpServer())
      .post('/api/v1/diagnostics/broker/publish')
      .set('X-API-Key', 'astra-science-dev-key')
      .send({ routingKey: 'alerts.test', payload: { ok: true } })
      .expect(201);

    expect(okRes.body.data.envelope.routingKey).toBe('alerts.test');
  });

  it('validates invalid NORAD IDs through custom NoradIdPipe & ScientificExceptionFilter', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/orbital/satellites/INVALID_ID')
      .expect(400);

    expect(res.body.ok).toBe(false);
    expect(res.body.error.statusCode).toBe(400);
    expect(res.body.error.requestId).toBeDefined();
  });

  it('serves live SGP4 orbital ephemeris and pass predictions', async () => {
    const satRes = await request(app.getHttpServer())
      .get('/api/v1/orbital/satellites?category=stations')
      .expect(200);
    expect(satRes.body.data.satellites.length).toBeGreaterThan(0);

    const passRes = await request(app.getHttpServer())
      .get('/api/v1/orbital/satellites/25544/passes?lat=35.4267&lon=-116.89&hours=24&minElevationDeg=5')
      .expect(200);
    expect(passRes.body.data.noradId).toBe(25544);
    expect(Array.isArray(passRes.body.data.passes)).toBe(true);
  });
});
