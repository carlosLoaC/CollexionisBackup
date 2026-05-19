import { createSwaggerConfig, swaggerCustomOptions } from '@collexionis/lib/swagger';
import { enableServiceObservability, initSentryForService } from '@collexionis/lib/nestjs';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import 'reflect-metadata';
import { AppModule } from './app.module';
import { StorageService } from './storage.service';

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

  const serviceIp = getEnvTrimmed('SERVICE_IP') || getEnvTrimmed('SERVICE_URL');
  const corsOriginsEnv = getEnvTrimmed('CORS_ORIGINS');
  const supabaseUrl = getEnvTrimmed('SUPABASE_URL');
  const supabaseServiceRole = getEnvTrimmed('SUPABASE_SERVICE_ROLE_KEY');
  const systemApiKey = getEnvTrimmed('SYSTEM_API_KEY');
  const upstashUrl = getEnvTrimmed('UPSTASH_REDIS_REST_URL');
  const upstashToken = getEnvTrimmed('UPSTASH_REDIS_REST_TOKEN');
  const databaseUrl = getEnvTrimmed('DATABASE_URL') || getEnvTrimmed('DATABASE_URL_SESSION');

  const missing: string[] = [];
  if (!serviceIp) missing.push('SERVICE_IP or SERVICE_URL');
  if (!corsOriginsEnv) missing.push('CORS_ORIGINS');
  if (!supabaseUrl) missing.push('SUPABASE_URL');
  if (!supabaseServiceRole) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!systemApiKey) missing.push('SYSTEM_API_KEY');
  if (!upstashUrl) missing.push('UPSTASH_REDIS_REST_URL');
  if (!upstashToken) missing.push('UPSTASH_REDIS_REST_TOKEN');
  if (!databaseUrl) missing.push('DATABASE_URL or DATABASE_URL_SESSION');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  assertHttpUrl('SERVICE_IP/SERVICE_URL', serviceIp as string, { requireHttps: true });
  assertHttpUrl('SUPABASE_URL', supabaseUrl as string, { requireHttps: true });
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

  const corsOriginsEnv = process.env.CORS_ORIGINS;
  const defaultCorsOrigins = [
    `http://${ipAddress}:${webPort}`,
    `http://${ipAddress}:4001`,
    `http://localhost:${webPort}`,
    'http://localhost:4001',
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
  const corsOriginOption: CorsOptions['origin'] = wildcardMatchers.length
    ? (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalizedOrigin = normalizeOrigin(origin);
        if (allowList.includes(normalizedOrigin)) return callback(null, true);
        if (wildcardMatchers.some((re) => re.test(normalizedOrigin))) return callback(null, true);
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

  const maxBodySizeBytes = Number(process.env.MAX_BODY_SIZE_BYTES || 30 * 1024 * 1024);
  app.use(express.json({ limit: `${maxBodySizeBytes}b` }));
  app.use(express.urlencoded({ extended: true, limit: `${maxBodySizeBytes}b` }));

  const logger = new Logger('Bootstrap');
  const sentryEnabled = initSentryForService('storage');
  if (sentryEnabled) logger.log('Sentry observability enabled');
  enableServiceObservability(app, 'storage', logger);
  const port = process.env.PORT ? Number(process.env.PORT) : 3001;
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

  const publicUrl = (process.env.SERVICE_IP || process.env.SERVICE_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  const swaggerConfig = createSwaggerConfig({
    serviceName: 'Storage',
    serviceDescription: 'Microservicio de almacenamiento de archivos con subida, signed/public URL y persistencia de referencias.',
    version: '1.0.0',
    swaggerUrl: publicUrl,
    tags: ['Storage', 'Health', 'Metrics'],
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
  const storageService = app.get(StorageService);

  logger.log(`✅ Storage service running on ${publicUrl}`);
  logger.log(`📚 Swagger docs: ${publicUrl}/docs`);
  logger.log(`❤️  Health check: ${publicUrl}/health`);
  logger.log(`📊 Metrics: ${publicUrl}/metrics`);
  logger.log(`🌐 API Base: ${publicUrl}/${apiPrefix}`);
  logger.log(`📦 Storage API: ${publicUrl}/${apiPrefix}/storage`);
  logger.log(`🗂️ Bucket: ${storageService.getDefaultBucket()}`);
  logger.log(`📐 Max body size: ${maxBodySizeBytes} bytes`);
  logger.log(`🔐 Internal auth: ${storageService.getInternalAuthSummary()}`);
}

bootstrap().catch((err) => {
  const bootstrapLogger = new Logger('Bootstrap');
  const errorStack = err instanceof Error ? err.stack : String(err);
  bootstrapLogger.error('Application failed to start', errorStack);
  process.exit(1);
});
