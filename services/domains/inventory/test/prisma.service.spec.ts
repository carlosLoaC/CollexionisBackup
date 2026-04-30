const connectMock = jest.fn();
const disconnectMock = jest.fn();
const queryRawUnsafeMock = jest.fn();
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
    $queryRawUnsafe = queryRawUnsafeMock;
  },
}));

import { PrismaService } from '../src/prisma.service';

describe('PrismaService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.INVENTORY_SCHEMA_GUARD;
    queryRawUnsafeMock.mockResolvedValue([{ exists: true }]);
  });

  afterAll(() => {
    process.env = originalEnv;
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
    expect(queryRawUnsafeMock).toHaveBeenCalled();
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('skips schema checks when INVENTORY_SCHEMA_GUARD is disabled', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.INVENTORY_SCHEMA_GUARD = 'false';

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = new PrismaService();

    await service.onModuleInit();

    expect(queryRawUnsafeMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith('[inventory][SchemaGuard] Disabled via INVENTORY_SCHEMA_GUARD flag');

    warnSpy.mockRestore();
  });
});
