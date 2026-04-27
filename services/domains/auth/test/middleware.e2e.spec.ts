import { Controller, Get, MiddlewareConsumer, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common/interfaces';
import request from 'supertest';
import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';
import { RateLimitMiddleware } from '../src/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from '../src/middleware/security-headers.middleware';

@Controller('test-auth')
class TestAuthController {
  @Get()
  getOk() {
    return { ok: true };
  }
}

@Controller('health')
class TestHealthController {
  @Get()
  getHealth() {
    return { ok: true };
  }
}

@Module({
  controllers: [TestAuthController, TestHealthController],
})
class TestMiddlewareModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(CorrelationIdMiddleware, SecurityHeadersMiddleware, RateLimitMiddleware)
      .forRoutes('*');
  }
}

describe('Middleware E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    const moduleRef = await Test.createTestingModule({
      imports: [TestMiddlewareModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('adds correlation/security headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/test-auth')
      .set('x-correlation-id', 'corr-e2e-1')
      .expect(200);

    expect(response.headers['x-correlation-id']).toBe('corr-e2e-1');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
  });

  it('does not aggressively throttle health endpoint', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer()).get('/health').expect(200);
    }
  });

  it('throttles route when limit is exceeded', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 120; i++) {
      await request(server).get('/test-auth');
    }

    const blocked = await request(server).get('/test-auth');
    expect(blocked.status).toBe(429);
    expect(blocked.body.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });
});
