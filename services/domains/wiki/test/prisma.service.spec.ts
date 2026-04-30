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
  });

  afterEach(() => {
    jest.useRealTimers();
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
      expect.objectContaining({ connectionString: process.env.DATABASE_URL })
    );
    expect(prismaPgMock).toHaveBeenCalledTimes(1);

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('retries once and then connects successfully', async () => {
    jest.useFakeTimers();
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '2';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '100';
    connectMock.mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValueOnce(undefined);

    const service = new PrismaService();
    const warnSpy = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);

    const pending = service.onModuleInit();
    await jest.advanceTimersByTimeAsync(300);
    await expect(pending).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Connect attempt 1/2 failed'));
    expect(connectMock).toHaveBeenCalledTimes(2);
  });

  it('throws timeout error when connect hangs', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '1';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '1';
    connectMock.mockImplementation(() => new Promise(() => undefined));

    const service = new PrismaService();

    await expect(service.onModuleInit()).rejects.toThrow('Prisma connection timed out after 1ms');
  });

  it('throws the last connection error after exhausting retries', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '1';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '100';
    connectMock.mockRejectedValueOnce(new Error('permanent failure'));

    const service = new PrismaService();

    await expect(service.onModuleInit()).rejects.toThrow('permanent failure');
  });
});
