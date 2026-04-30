import { createSwaggerConfig, swaggerCustomOptions } from '@collexionis/lib/swagger';
import { enableServiceObservability, initSentryForService } from '@collexionis/lib/nestjs';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import 'reflect-metadata';
import { AppModule } from './app.module';

function assertHttpUrl(name: string, value: string, { requireHttps }: { requireHttps: boolean }) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must start with http(s)`);
  }

  if (requireHttps && url.protocol !== 'https:') {
    throw new Error(`${name} must use https in production`);
  }
}

function assertStrongSecret(name: string, value: string, { minLength }: { minLength: number }) {
  const trimmed = value.trim();
  if (trimmed.length < minLength) {
    throw new Error(`${name} must be at least ${minLength} characters`);
  }
}

function getEnvTrimmed(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateCriticalEnv(isProduction: boolean) {
  if (!isProduction) return;

  const databaseUrl = getEnvTrimmed('DATABASE_URL');
  const serviceIp = getEnvTrimmed('SERVICE_IP');
  const corsOriginsEnv = getEnvTrimmed('CORS_ORIGINS') || getEnvTrimmed('CORS_ORIGIN');
  const systemApiKey = getEnvTrimmed('SYSTEM_API_KEY');
  const upstashUrl = getEnvTrimmed('UPSTASH_REDIS_REST_URL');
  const upstashToken = getEnvTrimmed('UPSTASH_REDIS_REST_TOKEN');

  const missing: string[] = [];
  if (!databaseUrl) missing.push('DATABASE_URL');
  if (!serviceIp) missing.push('SERVICE_IP');
  if (!corsOriginsEnv) missing.push('CORS_ORIGINS');
  if (!systemApiKey) missing.push('SYSTEM_API_KEY');
  if (!upstashUrl) missing.push('UPSTASH_REDIS_REST_URL');
  if (!upstashToken) missing.push('UPSTASH_REDIS_REST_TOKEN');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  assertHttpUrl('SERVICE_IP', serviceIp as string, { requireHttps: true });
  assertStrongSecret('SYSTEM_API_KEY', systemApiKey as string, { minLength: 32 });
  assertHttpUrl('UPSTASH_REDIS_REST_URL', upstashUrl as string, { requireHttps: true });

  const corsOriginList = (corsOriginsEnv as string).split(',').map((o) => o.trim()).filter(Boolean);
  if (corsOriginList.length === 0) {
    throw new Error('CORS_ORIGINS is required in production');
  }
  if (corsOriginList.some((o) => o === '*')) {
    throw new Error('CORS_ORIGINS must not contain "*" in production');
  }
  for (const origin of corsOriginList) {
    const normalized = origin.replace(/\/$/, '');
    if (normalized.includes('*')) {
      if (!normalized.startsWith('https://')) {
        throw new Error(`CORS_ORIGINS wildcard entries must start with https:// (got: ${origin})`);
      }
      continue;
    }
    if (!/^https?:\/\//i.test(normalized)) {
      throw new Error(`CORS_ORIGINS entries must be valid http(s) origins (got: ${origin})`);
    }
  }
}

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === 'production';
  validateCriticalEnv(isProduction);

  const ipAddress = process.env.IP_ADDRESS || 'localhost';
  const webPort = 4000;

  const corsOriginsEnv = process.env.CORS_ORIGINS || process.env.CORS_ORIGIN;
  const defaultCorsOrigins = [
    `http://${ipAddress}:${webPort}`, // Web
    `http://${ipAddress}:4001`, // Mobile
    `http://localhost:${webPort}`,
    `http://localhost:4001`,
  ];
  const corsOrigins = corsOriginsEnv
    ? corsOriginsEnv.split(',').map((origin) => origin.trim()).filter(Boolean)
    : defaultCorsOrigins;

  const app = await NestFactory.create(AppModule, {
    cors: {
      origin: corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'content-type',
        'authorization',
        'idempotency-key',
        'x-actor-id',
        'x-auth-user-id',
      ],
    },
  });
  const port = process.env.PORT ? Number(process.env.PORT) : 3001;
  const logger = new Logger('Bootstrap');
  const sentryEnabled = initSentryForService('profile');
  if (sentryEnabled) logger.log('Sentry observability enabled');
  enableServiceObservability(app, 'profile', logger);

  // API prefix configurable, default to '' (no prefix)
  // Prefijos profesionales

  const apiPrefix = 'api';
  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: 'health', method: RequestMethod.ALL },
      { path: 'metrics', method: RequestMethod.ALL },
      { path: 'docs', method: RequestMethod.ALL },
    ],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const publicUrl = process.env.SERVICE_IP?.replace(/\/$/, '') || `http://localhost:${port}`;
  const swaggerConfig = createSwaggerConfig({
    serviceName: 'Profile',
    serviceDescription:
      'Microservicio de perfiles (individual y organización) con gamificación, membresías y reputación.',
    version: '1.0.0',
    swaggerUrl: publicUrl,
    tags: ['Profile', 'Individual', 'Organization', 'Achievements', 'Health', 'Metrics'],
  });

  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, doc, swaggerCustomOptions);

  process.on('SIGTERM', async () => {
    logger.log('SIGTERM received. Starting graceful shutdown...');
    await app.close();
    logger.log('Application closed gracefully');
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    logger.log('SIGINT received. Starting graceful shutdown...');
    await app.close();
    logger.log('Application closed gracefully');
    process.exit(0);
  });

  await app.listen(port, '0.0.0.0');
  logger.log(`✅ Profile service running on ${publicUrl}`);
  logger.log(`📚 Swagger docs: ${publicUrl}/docs`);
  logger.log(`❤️  Health check: ${publicUrl}/health`);
  logger.log(`📊 Metrics: ${publicUrl}/metrics`);
  logger.log(`🌐 API Base: ${publicUrl}/${apiPrefix}`);
}

bootstrap().catch((err) => {
  const bootstrapLogger = new Logger('Bootstrap');
  const errorStack = err instanceof Error ? err.stack : String(err);
  bootstrapLogger.error('Fatal error during bootstrap', errorStack);
  process.exit(1);
});
