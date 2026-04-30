const connectMock = jest.fn();
const disconnectMock = jest.fn();
const poolMock = jest.fn();
const prismaPgMock = jest.fn();

jest.mock('pg', () => ({
  Pool: function Pool(this: unknown, options: unknown) {
    poolMock(options);
  },
}));

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: function PrismaPg(this: unknown, pool: unknown) {
    prismaPgMock(pool);
  },
}));

jest.mock('@collexionis/lib/prisma-client', () => ({
  PrismaClient: class PrismaClient {
    constructor(_: unknown) {}
    $connect = connectMock;
    $disconnect = disconnectMock;
  },
}));

import { Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPoolMax = process.env.PGPOOL_MAX;
  const originalSslMode = process.env.PGSSLMODE;
  const originalConnectTimeout = process.env.PRISMA_CONNECT_TIMEOUT_MS;
  const originalRetries = process.env.PRISMA_CONNECT_RETRIES;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db?pool_size=3';
    delete process.env.DATABASE_URL_SESSION;
    delete process.env.DATABASE_URL_TRANSACTION;
    delete process.env.NODE_ENV;
    delete process.env.PGPOOL_MAX;
    delete process.env.PGSSLMODE;
    delete process.env.PRISMA_CONNECT_TIMEOUT_MS;
    delete process.env.PRISMA_CONNECT_RETRIES;
    connectMock.mockResolvedValue(undefined);
    disconnectMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
    process.env.NODE_ENV = originalNodeEnv;
    process.env.PGPOOL_MAX = originalPoolMax;
    process.env.PGSSLMODE = originalSslMode;
    process.env.PRISMA_CONNECT_TIMEOUT_MS = originalConnectTimeout;
    process.env.PRISMA_CONNECT_RETRIES = originalRetries;
  });

  it('fails fast when no database url is configured', () => {
    delete process.env.DATABASE_URL;

    expect(() => new PrismaService()).toThrow('DATABASE_URL is required');
  });

  it('builds pg pool and adapter with derived settings', () => {
    process.env.NODE_ENV = 'production';
    process.env.PGPOOL_MAX = '10';
    process.env.PGSSLMODE = 'no-verify';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '1234';

    new PrismaService();

    expect(poolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 1234,
        max: 3,
        ssl: { rejectUnauthorized: false },
      }),
    );
    expect(prismaPgMock).toHaveBeenCalledTimes(1);
  });

  it('connects and disconnects on module lifecycle', async () => {
    const service = new PrismaService();

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('retries failed connections before succeeding', async () => {
    jest.useFakeTimers();
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    connectMock
      .mockRejectedValueOnce(new Error('first failure'))
      .mockRejectedValueOnce(new Error('second failure'))
      .mockResolvedValueOnce(undefined);

    const service = new PrismaService();
    const initPromise = service.onModuleInit();

    await jest.runOnlyPendingTimersAsync();
    await jest.runOnlyPendingTimersAsync();
    await expect(initPromise).resolves.toBeUndefined();

    expect(connectMock).toHaveBeenCalledTimes(3);
    expect(warnSpy).toHaveBeenCalledTimes(2);

    warnSpy.mockRestore();
    jest.useRealTimers();
  });
});
