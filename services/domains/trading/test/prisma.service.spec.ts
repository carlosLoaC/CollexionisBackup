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
  const envBackup = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...envBackup };
  });

  afterAll(() => {
    process.env = envBackup;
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

  it('caps pool max from url pool_size and applies ssl mode from connection string', () => {
    process.env.NODE_ENV = 'production';
    process.env.PGPOOL_MAX = '10';
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db?pool_size=3&sslmode=no-verify';

    new PrismaService();

    expect(poolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: process.env.DATABASE_URL,
        max: 3,
        ssl: { rejectUnauthorized: false },
      }),
    );
  });

  it('retries once and then connects successfully', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '2';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '20';
    connectMock.mockRejectedValueOnce(new Error('temporary-failure')).mockResolvedValueOnce(undefined);

    const service = new PrismaService();

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(connectMock).toHaveBeenCalledTimes(2);
  });

  it('throws timeout error when connection hangs', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PRISMA_CONNECT_RETRIES = '1';
    process.env.PRISMA_CONNECT_TIMEOUT_MS = '1';
    connectMock.mockImplementation(() => new Promise(() => undefined));

    const service = new PrismaService();

    await expect(service.onModuleInit()).rejects.toThrow('Prisma connection timed out after 1ms');
  });
});
