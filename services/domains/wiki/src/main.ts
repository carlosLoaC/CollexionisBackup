import { createSwaggerConfig, swaggerCustomOptions } from '@collexionis/lib/swagger';
import { enableServiceObservability, initSentryForService } from '@collexionis/lib/nestjs';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import 'reflect-metadata';
import { AppModule } from './app.module';

// Global BigInt JSON safety net (Plan Maestro 2026 — reliability):
// Prisma models in shared.prisma use BigInt for counters
// (totalListingDurationSeconds, xp, tokenBalance, etc.). Express'
// JSON.stringify cannot serialize BigInt → 500. We polyfill toJSON
// once at bootstrap so EVERY response is safe, not only the ones we
// remembered to wrap with serializeBigInt(). Encode as string to
// preserve precision over 2^53.
if (typeof (BigInt.prototype as any).toJSON !== 'function') {
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    value: function toJSON() {
      return this.toString();
    },
    writable: true,
    configurable: true,
  });
}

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
  if (!isProduction) {
    return;
  }

  const databaseUrl = getEnvTrimmed('DATABASE_URL');
  const serviceIp = getEnvTrimmed('SERVICE_IP');
  const corsOriginsEnv = getEnvTrimmed('CORS_ORIGINS');
  const systemApiKey = getEnvTrimmed('SYSTEM_API_KEY');
  const upstashUrl = getEnvTrimmed('UPSTASH_REDIS_REST_URL');
  const upstashToken = getEnvTrimmed('UPSTASH_REDIS_REST_TOKEN');

  const missing: string[] = [];
  if (!databaseUrl) missing.push('DATABASE_URL');
  if (!serviceIp) missing.push('SERVICE_IP');
  if (!corsOriginsEnv) missing.push('CORS_ORIGINS');
  if (!systemApiKey) missing.push('SYSTEM_API_KEY');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  // Strict production validations (military-grade: fail fast on misconfig)
  assertHttpUrl('SERVICE_IP', serviceIp as string, { requireHttps: true });
  assertStrongSecret('SYSTEM_API_KEY', systemApiKey as string, { minLength: 32 });

  // Rate limiting must be distributed in production (Upstash)
  if (!upstashUrl || !upstashToken) {
    throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production');
  }
  assertHttpUrl('UPSTASH_REDIS_REST_URL', upstashUrl, { requireHttps: true });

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

  const corsOriginsEnv = process.env.CORS_ORIGINS;
  const defaultCorsOrigins = [
    `http://${ipAddress}:${webPort}`, // Web
    `http://${ipAddress}:4001`, // Mobile
    `http://localhost:${webPort}`,
    `http://localhost:4001`,
  ];
  const corsOrigins = corsOriginsEnv
    ? corsOriginsEnv.split(',').map((origin) => origin.trim()).filter(Boolean)
    : defaultCorsOrigins;

  const normalizeOrigin = (origin: string) => origin.replace(/\/$/, '');
  const allowList = corsOrigins.map(normalizeOrigin);

  const wildcardToRegex = (pattern: string) => {
    const normalized = normalizeOrigin(pattern);
    if (!normalized.includes('*')) return null;
    const escaped = normalized.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const regexSource = `^${escaped.replace(/\\\*/g, '.*')}$`;
    return new RegExp(regexSource);
  };

  const wildcardMatchers = allowList.map(wildcardToRegex).filter(Boolean) as RegExp[];

  if (isProduction && allowList.length === 0) {
    throw new Error('CORS_ORIGINS is required in production');
  }

  const corsOriginOption: CorsOptions['origin'] = wildcardMatchers.length
    ? (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        const normalizedOrigin = normalizeOrigin(origin);
        if (allowList.includes(normalizedOrigin)) {
          return callback(null, true);
        }

        if (wildcardMatchers.some((re) => re.test(normalizedOrigin))) {
          return callback(null, true);
        }

        return callback(new Error('Not allowed by CORS'), false);
      }
    : allowList;

  const app = await NestFactory.create(AppModule, {
    cors: {
      origin: corsOriginOption,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'content-type',
        'authorization',
        'idempotency-key',
        'x-actor-id',
        'x-auth-user-id',
        'x-system-key',
        'x-system-api-key',
        'x-service-token',
      ],
    },
  });
  const port = process.env.PORT ? Number(process.env.PORT) : 3003;
  const logger = new Logger('Bootstrap');
  const sentryEnabled = initSentryForService('wiki');
  if (sentryEnabled) logger.log('Sentry observability enabled');
  enableServiceObservability(app, 'wiki', logger);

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
    serviceName: 'Wiki',
    serviceDescription: 'Microservicio de Wiki con colecciones, items y sugerencias comunitarias.',
    version: '1.0.0',
    swaggerUrl: publicUrl,
    tags: ['Collections', 'Publishers', 'Items', 'Health', 'Metrics'],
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
  logger.log(`✅ Wiki service running on ${publicUrl}`);
  logger.log(`📚 Swagger docs: ${publicUrl}/docs`);
  logger.log(`❤️  Health check: ${publicUrl}/health`);
  logger.log(`📊 Metrics: ${publicUrl}/metrics`);
  logger.log(`🌐 API Base: ${publicUrl}/${apiPrefix}`);
}

bootstrap().catch((err) => {
  const bootstrapLogger = new Logger('Bootstrap');
  const errorStack = err instanceof Error ? err.stack : String(err);
  bootstrapLogger.error('Application failed to start', errorStack);
  process.exit(1);
});
