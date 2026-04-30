const connectMock = jest.fn();
const disconnectMock = jest.fn();
const poolMock = jest.fn();
const prismaPgMock = jest.fn();

jest.mock('pg', () => ({
  Pool: function Pool(this: any, options: any) {
    poolMock(options);
  },
}));

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: function PrismaPg(this: any, pool: any) {
    prismaPgMock(pool);
  },
}));

jest.mock('@collexionis/lib/prisma-client', () => ({
  PrismaClient: class PrismaClient {
    constructor(_: any) {}
    $connect = connectMock;
    $disconnect = disconnectMock;
  },
}));

import { PrismaService } from '../src/prisma.service';

describe('PrismaService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    connectMock.mockResolvedValue(undefined);
    disconnectMock.mockResolvedValue(undefined);
    delete process.env.DATABASE_URL_SESSION;
    delete process.env.DATABASE_URL_TRANSACTION;
    delete process.env.PGPOOL_MAX;
    delete process.env.PGSSLMODE;
    delete process.env.NODE_ENV;
  });

  it('fails fast when DATABASE_URL is missing', () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    expect(() => new PrismaService()).toThrow('DATABASE_URL is required');

    process.env.DATABASE_URL = previous;
  });

  it('creates pool/adapter and connects-disconnects on module lifecycle', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

    const service = new PrismaService();
    expect(poolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: process.env.DATABASE_URL,
      }),
    );
    expect(prismaPgMock).toHaveBeenCalledTimes(1);

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('prefers session URL and constrains pool size from URL query', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db?pool_size=1';
    process.env.DATABASE_URL_SESSION = 'postgresql://user:pass@localhost:5432/db_session?pool_size=1';
    process.env.PGPOOL_MAX = '5';
    process.env.PGSSLMODE = 'no-verify';

    new PrismaService();

    expect(poolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: process.env.DATABASE_URL_SESSION,
        max: 1,
        ssl: { rejectUnauthorized: false },
      }),
    );
  });

  it('defaults to strict SSL in production when ssl mode is not provided', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

    new PrismaService();

    expect(poolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        ssl: { rejectUnauthorized: true },
      }),
    );
  });

  it('retries connection and eventually succeeds', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '2';
    connectMock.mockRejectedValueOnce(new Error('first fail')).mockResolvedValueOnce(undefined);
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const service = new PrismaService();
    await service.onModuleInit();

    expect(connectMock).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it('throws last error after exhausting retries', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '1';
    connectMock.mockRejectedValue(new Error('permanent failure'));

    const service = new PrismaService();
    await expect(service.onModuleInit()).rejects.toThrow('permanent failure');
  });
});
