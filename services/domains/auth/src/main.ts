import { createSwaggerConfig, swaggerCustomOptions } from '@collexionis/lib/swagger';
import { enableServiceObservability, initSentryForService } from '@collexionis/lib/nestjs';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import 'reflect-metadata';
import { AppModule } from './app.module';
import { BigIntSerializationInterceptor } from './interceptors/bigint-serialization.interceptor';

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

function validateCriticalEnv(isProduction: boolean) {
  const isTest = typeof process.env.JEST_WORKER_ID !== 'undefined';
  if (isTest) {
    return;
  }

  const redisUrl = String(process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const redisToken = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!redisUrl || !redisToken) {
    throw new Error(
      'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required for auth verification/password reset flows. Configure them in services/domains/auth/.env.dev (local) or Render env vars (production).',
    );
  }

  if (!isProduction) {
    return;
  }

  const requiredVars = [
    'DATABASE_URL',
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_JWT_SECRET',
    'SYSTEM_API_KEY',
    'CORS_ORIGINS',
    'SERVICE_IP',
    'PROFILE_SERVICE_URL',
    'EMAIL_SERVICE_URL',
    'PASSWORD_RESET_REDIRECT',
  ];

  const missing = requiredVars.filter((envName) => !process.env[envName]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  // Strict production validations (military-grade: fail fast on misconfig)
  assertHttpUrl('SERVICE_IP', process.env.SERVICE_IP as string, { requireHttps: true });
  assertHttpUrl('SUPABASE_URL', process.env.SUPABASE_URL as string, { requireHttps: true });
  assertHttpUrl('PROFILE_SERVICE_URL', process.env.PROFILE_SERVICE_URL as string, { requireHttps: true });
  assertHttpUrl('EMAIL_SERVICE_URL', process.env.EMAIL_SERVICE_URL as string, { requireHttps: true });
  assertHttpUrl('PASSWORD_RESET_REDIRECT', process.env.PASSWORD_RESET_REDIRECT as string, { requireHttps: true });

  assertStrongSecret('SYSTEM_API_KEY', process.env.SYSTEM_API_KEY as string, { minLength: 32 });
  assertStrongSecret('SUPABASE_JWT_SECRET', process.env.SUPABASE_JWT_SECRET as string, { minLength: 32 });

  // Rate limiting + verification store must be distributed in production (Upstash)
  assertHttpUrl('UPSTASH_REDIS_REST_URL', redisUrl, { requireHttps: true });

  const corsEnv = (process.env.CORS_ORIGINS as string).trim();
  const corsOrigins = corsEnv.split(',').map((o) => o.trim()).filter(Boolean);
  if (corsOrigins.length === 0) {
    throw new Error('CORS_ORIGINS is required in production');
  }
  if (corsOrigins.some((o) => o === '*')) {
    throw new Error('CORS_ORIGINS must not contain "*" in production');
  }
  for (const origin of corsOrigins) {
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
    'http://192.168.1.2', // Android device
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

  if (isProduction && corsOrigins.length === 0) {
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
      ],
    },
  });
  const port = process.env.PORT ? Number(process.env.PORT) : 3000;
  const logger = new Logger('Bootstrap');
  const sentryEnabled = initSentryForService('auth');
  if (sentryEnabled) logger.log('Sentry observability enabled');
  enableServiceObservability(app, 'auth', logger);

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
  app.useGlobalInterceptors(new BigIntSerializationInterceptor());

  // Usar SERVICE_IP para Swagger y logs
  const publicUrl = process.env.SERVICE_IP?.replace(/\/$/, '') || `http://localhost:${port}`;
  const swaggerConfig = createSwaggerConfig({
    serviceName: 'Auth',
    serviceDescription:
      'Microservicio de autenticación de Collexionis con perfiles/actores y emisión de JWT con contexto de actor activo',
    version: '1.0.0',
    swaggerUrl: publicUrl,
    tags: ['Individual Auth', 'Organization Auth', 'Health', 'Metrics'],
  });

  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, doc, swaggerCustomOptions);

  // Graceful shutdown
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
  logger.log(`✅ Auth service running on ${publicUrl}`);
  logger.log(`📚 Swagger docs: ${publicUrl}/docs`);
  logger.log(`❤️  Health check: ${publicUrl}/health`);
  logger.log(`📊 Metrics: ${publicUrl}/metrics`);
  logger.log(`🌐 API Base: ${publicUrl}/api`);
}

bootstrap().catch((err) => {
  console.error('Fatal error during bootstrap:', err);
  process.exit(1);
});
