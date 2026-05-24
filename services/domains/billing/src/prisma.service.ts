import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { Pool } from 'pg';

type SchemaCheck = { label: string; query: string };

const REQUIRED_SCHEMA_CHECKS: SchemaCheck[] = [
  {
    label: 'table public."EconomyPlan"',
    query: `SELECT to_regclass('public."EconomyPlan"') IS NOT NULL AS "exists";`,
  },
  {
    label: 'table public."EconomyTokenLedger"',
    query: `SELECT to_regclass('public."EconomyTokenLedger"') IS NOT NULL AS "exists";`,
  },
  {
    label: 'table public."PaymentIntent"',
    query: `SELECT to_regclass('public."PaymentIntent"') IS NOT NULL AS "exists";`,
  },
  {
    label: 'table public."PaymentWebhookEvent"',
    query: `SELECT to_regclass('public."PaymentWebhookEvent"') IS NOT NULL AS "exists";`,
  },
  {
    label: 'table public."EconomyAchievementUnlock"',
    query: `SELECT to_regclass('public."EconomyAchievementUnlock"') IS NOT NULL AS "exists";`,
  },
];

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
    const defaultPoolMax = isProduction ? 2 : 1;
    const poolMax = Number.isFinite(poolMaxEnv) && poolMaxEnv > 0 ? poolMaxEnv : defaultPoolMax;

    let sslMode = String(process.env.PGSSLMODE || '').trim().toLowerCase();
    if (!sslMode) {
      try {
        const parsed = new URL(connectionString);
        sslMode = String(parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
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
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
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
    const maxAttempts = Math.max(1, Number(process.env.PRISMA_CONNECT_RETRIES || 5));

    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await new Promise<void>((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            reject(new Error(`Prisma connection timed out after ${effectiveTimeoutMs}ms`));
          }, effectiveTimeoutMs);
          Promise.resolve(this.$connect())
            .then(() => { clearTimeout(timeoutId); resolve(); })
            .catch((err) => { clearTimeout(timeoutId); reject(err); });
        });
        await this.assertSchemaCompatibility();
        return;
      } catch (err: unknown) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('[billing][SchemaGuard]')) {
          throw err instanceof Error ? err : new Error(String(err));
        }
        if (attempt < maxAttempts) {
          const backoffMs = Math.min(5000, 250 * attempt);
          console.warn(
            `[billing][Prisma] Connect attempt ${attempt}/${maxAttempts} failed (${message}). Retrying in ${backoffMs}ms...`,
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

  private async assertSchemaCompatibility() {
    const guardRaw = String(process.env.BILLING_SCHEMA_GUARD || '').trim().toLowerCase();
    if (guardRaw === '0' || guardRaw === 'false' || guardRaw === 'off') {
      console.warn('[billing][SchemaGuard] Disabled via BILLING_SCHEMA_GUARD flag');
      return;
    }

    const missing: string[] = [];
    for (const check of REQUIRED_SCHEMA_CHECKS) {
      const rows = (await this.$queryRawUnsafe(check.query)) as Array<{ exists?: boolean | string | number }>;
      const existsRaw = rows?.[0]?.exists;
      const exists = existsRaw === true || existsRaw === 't' || existsRaw === 1;
      if (!exists) missing.push(check.label);
    }

    if (missing.length === 0) return;

    throw new Error(
      `[billing][SchemaGuard] Incompatible database schema detected. Missing: ${missing.join(', ')}. ` +
        `Apply the latest migration set (migrations/migration.sql + history) before starting billing service.`,
    );
  }
}
