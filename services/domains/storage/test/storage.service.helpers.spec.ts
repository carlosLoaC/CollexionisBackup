import { InternalServerErrorException } from '@nestjs/common';
import { StorageService } from '../src/storage.service';
import { StorageAuthService } from '../src/storage-auth.service';

describe('StorageService helpers', () => {
  const envBackup = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
    SUPABASE_STORAGE_BUCKETS: process.env.SUPABASE_STORAGE_BUCKETS,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_SESSION: process.env.DATABASE_URL_SESSION,
  };

  const createService = () => {
    const authService = {
      assertAuthorized: jest.fn(),
      getInternalAuthSummary: jest.fn().mockReturnValue('enabled'),
    } as unknown as StorageAuthService;
    return new StorageService(authService) as any;
  };

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://supabase.example.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'collexionis';
    process.env.SUPABASE_STORAGE_BUCKETS = 'profile-images,collection-images';
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_SESSION;
    (global as any).fetch = jest.fn();
  });

  afterEach(() => {
    process.env.SUPABASE_URL = envBackup.SUPABASE_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = envBackup.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_STORAGE_BUCKET = envBackup.SUPABASE_STORAGE_BUCKET;
    process.env.SUPABASE_STORAGE_BUCKETS = envBackup.SUPABASE_STORAGE_BUCKETS;
    process.env.DATABASE_URL = envBackup.DATABASE_URL;
    process.env.DATABASE_URL_SESSION = envBackup.DATABASE_URL_SESSION;
  });

  it('normalizes paths and mime extensions', () => {
    const service = createService();

    expect(service.sanitizePathSegment('  a b/c*  ')).toBe('a-b-c');
    expect(service.extensionFromMimeType('image/jpeg')).toBe('jpg');
    expect(service.extensionFromMimeType('image/png')).toBe('png');
    expect(service.extensionFromMimeType('image/webp')).toBe('webp');
    expect(service.extensionFromMimeType('image/gif')).toBe('gif');
    expect(service.extensionFromMimeType('image/svg+xml')).toBe('svg');
    expect(service.extensionFromMimeType('image/heic')).toBe('heic');
    expect(service.extensionFromMimeType('application/json')).toBe('json');
    expect(service.extensionFromMimeType(undefined)).toBe('bin');
  });

  it('maps scope folders and buckets', () => {
    const service = createService();

    expect(service.getScopeFolder('avatar')).toBe('avatars');
    expect(service.getScopeFolder('organizationLogo')).toBe('organization-logos');
    expect(service.getScopeFolder('collectionImage')).toBe('collections');
    expect(service.getScopeFolder('itemImage')).toBe('items');
    expect(service.getScopeFolder('userItemMedia')).toBe('user-items');
    expect(service.getScopeFolder('random custom')).toBe('random-custom');

    expect(service.getBucketForScope('avatar')).toBe('profile-images');
    expect(service.getBucketForScope('collectionImage')).toBe('collection-images');
    expect(service.getBucketForScope('itemVersionImage')).toBe('item-version-images');
    expect(service.getBucketForScope('userItemMedia')).toBe('inventory-images');
    expect(service.getBucketForScope('unknown')).toBe('collexionis');
  });

  it('builds storage paths and encodes object keys', () => {
    const service = createService();

    const withExtension = service.buildStoragePathFromInput('a/b/file.png', 'jpg');
    const withoutExtension = service.buildStoragePathFromInput('a/b/file', 'jpg');
    const emptyInput = service.buildStoragePathFromInput('///', 'png');

    expect(withExtension).toBe('a/b/file.png');
    expect(withoutExtension).toBe('a/b/file.jpg');
    expect(emptyInput).toBe('file/file/file/file.png');

    expect(service.encodeStoragePath('a b/c+d.png')).toBe('a%20b/c%2Bd.png');
  });

  it('parses supabase payloads and extracts error messages', () => {
    const service = createService();

    expect(service.parseSupabasePayload('')).toBeNull();
    expect(service.parseSupabasePayload('{"ok":true}')).toEqual({ ok: true });
    expect(service.parseSupabasePayload('not-json')).toEqual({ raw: 'not-json' });

    expect(service.extractSupabaseErrorMessage({ message: 'm1' })).toBe('m1');
    expect(service.extractSupabaseErrorMessage({ error: 'm2' })).toBe('m2');
    expect(service.extractSupabaseErrorMessage({ nope: 'x' })).toBeNull();
    expect(service.extractSupabaseErrorMessage(null)).toBeNull();
  });

  it('throws on callSupabaseStorage when config is missing', async () => {
    process.env.SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
    const service = createService();

    await expect(service.callSupabaseStorage('/x', { method: 'GET' })).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('handles callSupabaseStorage success and failure responses', async () => {
    const service = createService();
    const fetchMock = global.fetch as jest.Mock;

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => '{"a":1}',
    });

    await expect(service.callSupabaseStorage('/x', { method: 'GET' })).resolves.toEqual({ a: 1 });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: 'ERR',
      text: async () => '{"message":"boom"}',
    });

    await expect(service.callSupabaseStorage('/x', { method: 'GET' })).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('handles bucket existence and creation branches', async () => {
    const service = createService();
    const listSpy = jest.spyOn(service, 'listBuckets');
    const createSpy = jest.spyOn(service, 'createBucket').mockResolvedValue(undefined);

    listSpy.mockResolvedValueOnce([{ id: 'collexionis' }]);
    await service.ensureBucketExists('collexionis');
    expect(createSpy).not.toHaveBeenCalled();

    listSpy.mockResolvedValueOnce([]);
    await service.ensureBucketExists('new-bucket');
    expect(createSpy).toHaveBeenCalledWith('new-bucket');

    await service.ensureBucketExists('');
  });

  it('creates signed URL for multiple supabase response shapes', async () => {
    const service = createService();
    const callSpy = jest.spyOn(service, 'callSupabaseStorage');

    callSpy.mockResolvedValueOnce({ signedURL: 'https://cdn/signed' });
    await expect(service.createSignedUrl('b', 'p', 10)).resolves.toBe('https://cdn/signed');

    callSpy.mockResolvedValueOnce({ signedURL: '/storage/v1/object/sign/b/p?x=1' });
    await expect(service.createSignedUrl('b', 'p', 10)).resolves.toContain('/storage/v1/object/sign/b/p?x=1');

    callSpy.mockResolvedValueOnce({ signedUrl: '/object/sign/b/p?x=2' });
    await expect(service.createSignedUrl('b', 'p', 10)).resolves.toContain('/storage/v1/object/sign/b/p?x=2');

    callSpy.mockResolvedValueOnce({ signedUrl: '/x/y' });
    await expect(service.createSignedUrl('b', 'p', 10)).resolves.toContain('/storage/v1/x/y');

    callSpy.mockResolvedValueOnce({});
    await expect(service.createSignedUrl('b', 'p', 10)).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('uploadToSupabaseStorage and deleteFromSupabaseStorage call expected endpoints', async () => {
    const service = createService();
    const ensureSpy = jest.spyOn(service, 'ensureBucketExists').mockResolvedValue(undefined);
    const callSpy = jest.spyOn(service, 'callSupabaseStorage').mockResolvedValue(undefined);

    await service.uploadToSupabaseStorage({
      bucket: 'inventory-images',
      path: 'a/b.png',
      contentType: 'image/png',
      data: Buffer.from('x'),
      upsert: true,
    });

    await service.deleteFromSupabaseStorage('inventory-images', 'a/b.png');

    expect(ensureSpy).toHaveBeenCalledWith('inventory-images');
    expect(callSpy).toHaveBeenCalledTimes(2);
  });

  it('persistLink handles invalid scope, missing db pool and db errors', async () => {
    const service = createService();

    await expect(service.persistLink('invalid-scope', 'id1', 'u')).resolves.toBe(false);

    const dbPool = { query: jest.fn().mockResolvedValue({ rowCount: 1 }), end: jest.fn() };
    Object.defineProperty(service, 'dbPool', { value: dbPool, configurable: true });

    await expect(service.persistLink('avatar', 'id1', 'u')).resolves.toBe(true);

    dbPool.query.mockRejectedValueOnce(new Error('db down'));
    await expect(service.persistLink('avatar', 'id1', 'u')).resolves.toBe(false);
  });

  it('onModuleDestroy closes db pool when configured', async () => {
    const service = createService();
    const dbPool = { query: jest.fn(), end: jest.fn().mockResolvedValue(undefined) };
    Object.defineProperty(service, 'dbPool', { value: dbPool, configurable: true });

    await service.onModuleDestroy();
    expect(dbPool.end).toHaveBeenCalledTimes(1);
  });

  it('covers simple public status/helper methods', () => {
    const service = createService();

    expect(service.getDefaultBucket()).toBe('collexionis');
    expect(service.getInternalAuthSummary()).toBe('enabled');
    expect(service.isStorageConfigured()).toBe(true);
    expect(service.isDbConfigured()).toBe(false);
    expect(service.getRootStatus()).toEqual({ service: 'storage', message: 'Storage service running' });
    expect(service.getDocs()).toEqual(
      expect.objectContaining({
        service: 'storage',
        endpoints: expect.any(Object),
        scopes: expect.any(Array),
      }),
    );

    const headers = { 'x-system-key': 'k' };
    service.assertAuthorized(headers);
    expect((service as any).storageAuthService.assertAuthorized).toHaveBeenCalledWith(headers);
  });
});
