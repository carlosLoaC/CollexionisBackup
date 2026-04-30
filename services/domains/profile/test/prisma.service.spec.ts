jest.mock('@collexionis/lib/prisma-client', () => {
  class PrismaClient {
    $connect = jest.fn();
    $disconnect = jest.fn();

    constructor(_options?: unknown) {}
  }

  return { PrismaClient };
});

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn().mockImplementation((pool: unknown) => ({ pool })),
}));

jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation((options: unknown) => ({ options })),
}));

import { Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { PrismaService } from '../src/prisma.service';

describe('PrismaService', () => {
  const envBackup = {
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_SESSION: process.env.DATABASE_URL_SESSION,
    DATABASE_URL_TRANSACTION: process.env.DATABASE_URL_TRANSACTION,
    NODE_ENV: process.env.NODE_ENV,
    PRISMA_CONNECT_TIMEOUT_MS: process.env.PRISMA_CONNECT_TIMEOUT_MS,
    PRISMA_CONNECT_RETRIES: process.env.PRISMA_CONNECT_RETRIES,
    PGPOOL_MAX: process.env.PGPOOL_MAX,
    PGSSLMODE: process.env.PGSSLMODE,
  };

  const restoreEnv = (key: string, value: string | undefined) => {
    if (value === undefined) {
      delete process.env[key];
      return;
    }
    process.env[key] = value;
  };

  afterEach(() => {
    restoreEnv('DATABASE_URL', envBackup.DATABASE_URL);
    restoreEnv('DATABASE_URL_SESSION', envBackup.DATABASE_URL_SESSION);
    restoreEnv('DATABASE_URL_TRANSACTION', envBackup.DATABASE_URL_TRANSACTION);
    restoreEnv('NODE_ENV', envBackup.NODE_ENV);
    restoreEnv('PRISMA_CONNECT_TIMEOUT_MS', envBackup.PRISMA_CONNECT_TIMEOUT_MS);
    restoreEnv('PRISMA_CONNECT_RETRIES', envBackup.PRISMA_CONNECT_RETRIES);
    restoreEnv('PGPOOL_MAX', envBackup.PGPOOL_MAX);
    restoreEnv('PGSSLMODE', envBackup.PGSSLMODE);
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('throws when no database url is configured', () => {
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_SESSION;
    delete process.env.DATABASE_URL_TRANSACTION;

    expect(() => new PrismaService()).toThrow('DATABASE_URL is required');
  });

  it('uses session url precedence and pool size min with pool_size query param', () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.DATABASE_URL_SESSION = 'postgresql://db/session?pool_size=1';
    process.env.PGPOOL_MAX = '5';
    process.env.NODE_ENV = 'production';

    new PrismaService();

    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: 'postgresql://db/session?pool_size=1',
        max: 1,
      }),
    );
  });

  it('falls back safely when DATABASE_URL is not a valid URL string', () => {
    process.env.DATABASE_URL = 'not-a-valid-url';
    process.env.PGPOOL_MAX = '3';
    process.env.NODE_ENV = 'development';
    process.env.PGSSLMODE = 'disable';

    expect(() => new PrismaService()).not.toThrow();
    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: 'not-a-valid-url',
        max: 3,
      }),
    );
  });

  it('applies no-verify ssl mode when configured', () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.PGSSLMODE = 'no-verify';

    new PrismaService();

    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        ssl: { rejectUnauthorized: false },
      }),
    );
  });

  it('derives ssl mode from url when PGSSLMODE is unset', () => {
    process.env.NODE_ENV = 'development';
    process.env.DATABASE_URL = 'postgresql://db/main?sslmode=require';
    delete process.env.PGSSLMODE;

    new PrismaService();

    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        ssl: { rejectUnauthorized: true },
      }),
    );
  });

  it('connects successfully on first attempt', async () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '20';
    const service = new PrismaService() as unknown as { $connect: jest.Mock };
    service.$connect.mockResolvedValue(undefined);

    await expect((service as unknown as PrismaService).onModuleInit()).resolves.toBeUndefined();
    expect(service.$connect).toHaveBeenCalledTimes(1);
  });

  it('retries on failure and logs warning before succeeding', async () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '20';
    process.env.PRISMA_CONNECT_RETRIES = '2';

    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const service = new PrismaService() as unknown as { $connect: jest.Mock };
    service.$connect.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(undefined);

    await expect((service as unknown as PrismaService).onModuleInit()).resolves.toBeUndefined();
    expect(service.$connect).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('throws after exhausting retries', async () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '20';
    process.env.PRISMA_CONNECT_RETRIES = '2';

    const service = new PrismaService() as unknown as { $connect: jest.Mock };
    service.$connect.mockRejectedValue(new Error('permanent-failure'));

    await expect((service as unknown as PrismaService).onModuleInit()).rejects.toThrow('permanent-failure');
    expect(service.$connect).toHaveBeenCalledTimes(2);
  });

  it('throws timeout error when connect does not resolve within timeout', async () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '5';
    process.env.PRISMA_CONNECT_RETRIES = '1';

    const service = new PrismaService() as unknown as { $connect: jest.Mock };
    service.$connect.mockImplementation(() => new Promise(() => undefined));

    await expect((service as unknown as PrismaService).onModuleInit()).rejects.toThrow(
      'Prisma connection timed out after 5ms',
    );
  });

  it('disconnects on module destroy', async () => {
    process.env.DATABASE_URL = 'postgresql://db/main';
    const service = new PrismaService() as unknown as { $disconnect: jest.Mock };
    service.$disconnect.mockResolvedValue(undefined);

    await expect((service as unknown as PrismaService).onModuleDestroy()).resolves.toBeUndefined();
    expect(service.$disconnect).toHaveBeenCalledTimes(1);
  });
});
