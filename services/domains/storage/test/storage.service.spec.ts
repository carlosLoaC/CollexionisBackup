import { BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { StorageService } from '../src/storage.service';
import { StorageAuthService } from '../src/storage-auth.service';

type MockFetchResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  text: () => Promise<string>;
};

const makeResponse = (status: number, payload: unknown): MockFetchResponse => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status >= 200 && status < 300 ? 'OK' : 'ERROR',
  text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload)),
});

describe('StorageService', () => {
  const envBackup = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
    SUPABASE_STORAGE_SIGNED_URL_EXPIRATION: process.env.SUPABASE_STORAGE_SIGNED_URL_EXPIRATION,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_SESSION: process.env.DATABASE_URL_SESSION,
  };

  let fetchMock: jest.Mock;

  const createService = () => {
    const authService = {
      assertAuthorized: jest.fn(),
      getInternalAuthSummary: jest.fn().mockReturnValue('enabled'),
    } as unknown as StorageAuthService;

    return new StorageService(authService);
  };

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://supabase.example.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'collexionis';
    process.env.SUPABASE_STORAGE_SIGNED_URL_EXPIRATION = '3600';
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_SESSION;

    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env.SUPABASE_URL = envBackup.SUPABASE_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = envBackup.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_STORAGE_BUCKET = envBackup.SUPABASE_STORAGE_BUCKET;
    process.env.SUPABASE_STORAGE_SIGNED_URL_EXPIRATION = envBackup.SUPABASE_STORAGE_SIGNED_URL_EXPIRATION;
    process.env.DATABASE_URL = envBackup.DATABASE_URL;
    process.env.DATABASE_URL_SESSION = envBackup.DATABASE_URL_SESSION;
  });

  it('returns public url and validates required path', async () => {
    const service = createService();

    await expect(service.getPublicUrl({ path: '' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.getPublicUrl({ path: 'avatars/me.png', bucket: 'profile-images' })).resolves.toEqual({
      bucket: 'profile-images',
      path: 'avatars/me.png',
      publicUrl: 'https://supabase.example.co/storage/v1/object/public/profile-images/avatars/me.png',
    });
  });

  it('uploads and signs objects with deterministic path when path is provided', async () => {
    fetchMock
      .mockResolvedValueOnce(makeResponse(200, [{ id: 'profile-images', name: 'profile-images' }]))
      .mockResolvedValueOnce(makeResponse(200, { ok: true }))
      .mockResolvedValueOnce(makeResponse(200, { signedURL: '/object/sign/profile-images/a/b.png?token=abc' }));

    const service = createService();

    const result = await service.upload({
      scope: 'avatar',
      path: 'a/b',
      mimeType: 'image/png',
      file: Buffer.from('x').toString('base64'),
      makePublic: true,
      persist: false,
      upsert: false,
    });

    expect(result.bucket).toBe('profile-images');
    expect(result.storagePath).toBe('a/b.png');
    expect(result.publicUrl).toBe(
      'https://supabase.example.co/storage/v1/object/public/profile-images/a/b.png',
    );
    expect(result.signedUrl).toContain('/storage/v1/object/sign/profile-images/a/b.png');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('throws on invalid upload payload', async () => {
    const service = createService();

    await expect(service.upload({})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.upload({ file: 'data:image/png;base64,' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deletes object and clears persisted link when db row exists', async () => {
    fetchMock
      .mockResolvedValueOnce(makeResponse(200, { ok: true }));

    const service = createService();
    const dbPool = {
      query: jest.fn().mockResolvedValue({ rowCount: 1 }),
      end: jest.fn().mockResolvedValue(undefined),
    };

    Object.defineProperty(service, 'dbPool', {
      value: dbPool,
      configurable: true,
    });

    const result = await service.delete({
      bucket: 'profile-images',
      path: 'avatars/me.png',
      scope: 'avatar',
      entityId: 'profile-1',
      clearPersistedLink: true,
    });

    expect(result).toEqual({
      deleted: true,
      bucket: 'profile-images',
      path: 'avatars/me.png',
      persisted: true,
    });
    expect(dbPool.query).toHaveBeenCalledTimes(1);
  });

  it('throws if signed-url payload cannot be parsed from supabase response', async () => {
    fetchMock.mockResolvedValueOnce(makeResponse(200, 'not-json-payload'));
    const service = createService();

    await expect(service.getSignedUrl({ path: 'avatars/me.png' })).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('skips bucket bootstrap on startup when storage is not configured', async () => {
    process.env.SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';

    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const service = createService();

    await service.onModuleInit();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
