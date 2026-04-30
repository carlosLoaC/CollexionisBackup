import { createSwaggerConfig, swaggerCustomOptions } from '@collexionis/lib/swagger';
import { enableServiceObservability, initSentryForService } from '@collexionis/lib/nestjs';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import 'reflect-metadata';
import { EmailModule } from './email.module';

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
  if (!isProduction) return;

  // Base requirements for running safely on Render
  const requiredVars = [
    'NODE_ENV',
    'SERVICE_IP',
    'CORS_ORIGINS',
    'SYSTEM_API_KEY',
    'EMAIL_PROVIDER',
    'EMAIL_FROM',
  ];
  const missing = requiredVars.filter((envName) => !process.env[envName]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  // Provider-specific requirements
  const provider = String(process.env.EMAIL_PROVIDER || '').toLowerCase();
  const brevoDisabled = String(process.env.BREVO_DISABLE || '').toLowerCase() === 'true';
  if (provider === 'brevo' && !brevoDisabled && !process.env.BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is required when EMAIL_PROVIDER=brevo and BREVO_DISABLE=false');
  }

  if (provider === 'brevo' && !brevoDisabled) {
    const brevoApiKey = String(
      process.env.BREVO_API_KEY || process.env.BREVO_API_V3_KEY || process.env.SENDINBLUE_API_KEY || '',
    ).trim();

    if (/^xsmtpsib-/i.test(brevoApiKey)) {
      throw new Error(
        'BREVO_API_KEY appears to be an SMTP key (xsmtpsib-...). Use a Brevo API v3 key (xkeysib-...) for EMAIL_PROVIDER=brevo.',
      );
    }
  }

  // Rate limiting must be distributed in production (Upstash)
  const redisUrl = String(process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const redisToken = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!redisUrl || !redisToken) {
    throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production');
  }
  assertHttpUrl('UPSTASH_REDIS_REST_URL', redisUrl, { requireHttps: true });

  // Strict production validations (military-grade: fail fast on misconfig)
  assertHttpUrl('SERVICE_IP', process.env.SERVICE_IP as string, { requireHttps: true });
  assertStrongSecret('SYSTEM_API_KEY', process.env.SYSTEM_API_KEY as string, { minLength: 32 });

  const emailFrom = String(process.env.EMAIL_FROM || '').trim();
  if (!emailFrom.includes('@') || /\s/.test(emailFrom)) {
    throw new Error('EMAIL_FROM must be a valid email address');
  }

  const corsEnv = String(process.env.CORS_ORIGINS || '').trim();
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

  if (isProduction && allowList.length === 0) {
    throw new Error('CORS_ORIGINS is required in production');
  }

  const corsOriginFn: NonNullable<CorsOptions['origin']> = (origin, callback) => {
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
      };

  const corsOriginOption = wildcardMatchers.length ? corsOriginFn : allowList;

  const app = await NestFactory.create(EmailModule, {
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
  const maxBodySizeBytes = Number(process.env.MAX_BODY_SIZE_BYTES || 1024 * 1024);
  app.use(express.json({ limit: `${maxBodySizeBytes}b` }));
  app.use(express.urlencoded({ extended: true, limit: `${maxBodySizeBytes}b` }));

  const port = process.env.PORT ? Number(process.env.PORT) : 3002;
  const logger = new Logger('Bootstrap');
  const sentryEnabled = initSentryForService('email');
  if (sentryEnabled) logger.log('Sentry observability enabled');
  enableServiceObservability(app, 'email', logger);

  // API prefix configurable, default to '' (no prefix)
  // Prefijos profesionales
  const apiPrefix = 'api';
  app.setGlobalPrefix(apiPrefix, { exclude: [
    { path: 'health', method: RequestMethod.ALL },
    { path: 'metrics', method: RequestMethod.ALL },
    { path: 'docs', method: RequestMethod.ALL },
  ] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Usar SERVICE_IP para Swagger y logs
  const publicUrl = process.env.SERVICE_IP?.replace(/\/$/, '') || `http://localhost:${port}`;
  const swaggerConfig = createSwaggerConfig({
    serviceName: 'Email',
    serviceDescription:
      'Microservicio de email de Collexionis para envío de notificaciones, verificaciones, y comunicaciones transaccionales usando Brevo',
    version: '1.0.0',
    swaggerUrl: publicUrl,
    tags: ['Email', 'Health', 'Metrics'],
  });

  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  // Montar Swagger en /docs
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
  logger.log(`✅ Email service running on ${publicUrl}`);
  logger.log(`📚 Swagger docs: ${publicUrl}/docs`);
  logger.log(`❤️  Health check: ${publicUrl}/health`);
  logger.log(`📊 Metrics: ${publicUrl}/metrics`);
  logger.log(`🌐 API Base: ${publicUrl}/api`);
}

bootstrap().catch((err) => {
  const bootstrapLogger = new Logger('Bootstrap');
  const errorStack = err instanceof Error ? err.stack : String(err);
  bootstrapLogger.error('Fatal error during bootstrap', errorStack);
  process.exit(1);
})
