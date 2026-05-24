import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { Pool } from 'pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const connectionString =
      process.env.DATABASE_URL_SESSION ||
      process.env.DATABASE_URL_TRANSACTION ||
      process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required');
    }

    const isProduction = process.env.NODE_ENV === 'production';
    const connectTimeoutMs = Number(process.env.PRISMA_CONNECT_TIMEOUT_MS || 15000);
    const poolMaxEnv = Number(process.env.PGPOOL_MAX);
    const poolSizeFromUrl = (() => {
      try {
        const raw = new URL(connectionString).searchParams.get('pool_size');
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
      } catch {
        return null;
      }
    })();
    const defaultPoolMax = isProduction ? 2 : 1;
    const configuredPoolMax = Number.isFinite(poolMaxEnv) && poolMaxEnv > 0 ? poolMaxEnv : defaultPoolMax;
    const poolMax = poolSizeFromUrl ? Math.min(configuredPoolMax, poolSizeFromUrl) : configuredPoolMax;

    let sslMode = String(process.env.PGSSLMODE || '').trim().toLowerCase();
    if (!sslMode) {
      try {
        const parsed = new URL(connectionString);
        const fromUrl = String(parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
        if (fromUrl) sslMode = fromUrl;
      } catch {
        // ignore
      }
    }
    const ssl =
      sslMode === 'disable'
        ? undefined
        : sslMode === 'no-verify'
          ? ({ rejectUnauthorized: false } as const)
          : sslMode === 'require' || sslMode === 'verify-full' || sslMode === 'verify-ca'
            ? ({ rejectUnauthorized: true } as const)
            : isProduction
              ? ({ rejectUnauthorized: true } as const)
              : undefined;

    const pool = new Pool({
      connectionString,
      connectionTimeoutMillis: Number.isFinite(connectTimeoutMs) ? connectTimeoutMs : 15000,
      max: poolMax,
      ssl,
      // Supabase free tier cierra conexiones idle silenciosamente. TCP keepalive
      // permite al OS detectar el socket muerto antes de que pg-pool lo entregue.
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      // Reciclar conexiones idle antes de que el servidor las mate.
      idleTimeoutMillis: 30_000,
    });
    pool.on('error', (err) => {
      // eslint-disable-next-line no-console
      console.warn('[prisma-pool] idle client error (recovered)', (err as Error)?.message ?? err);
    });
    const adapter = new PrismaPg(pool);
    super({ adapter });
  }

  async onModuleInit() {
    const timeoutMs = Number(process.env.PRISMA_CONNECT_TIMEOUT_MS || 15000);
    const effectiveTimeoutMs = Number.isFinite(timeoutMs) ? timeoutMs : 15000;
    const retriesEnv = Number(process.env.PRISMA_CONNECT_RETRIES || 5);
    const maxAttempts = Number.isFinite(retriesEnv) && retriesEnv > 0 ? retriesEnv : 5;

    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await new Promise<void>((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            reject(new Error(`Prisma connection timed out after ${effectiveTimeoutMs}ms`));
          }, effectiveTimeoutMs);

          Promise.resolve(this.$connect())
            .then(() => {
              clearTimeout(timeoutId);
              resolve();
            })
            .catch((err) => {
              clearTimeout(timeoutId);
              reject(err);
            });
        });
        return;
      } catch (err: unknown) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);
        if (attempt < maxAttempts) {
          const backoffMs = Math.min(5000, 250 * attempt);
          console.warn(
            `[notifications][Prisma] Connect attempt ${attempt}/${maxAttempts} failed (${message}). Retrying in ${backoffMs}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

