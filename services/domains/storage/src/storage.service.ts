import {
    BadRequestException,
    Injectable,
    InternalServerErrorException,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
  PayloadTooLargeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { StorageAuthService } from './storage-auth.service';

type UploadBody = {
  Scope?: string;
  File?: string;
  EntityId?: string;
  UserId?: string;
  Path?: string;
  FileName?: string;
  MimeType?: string;
  Base64?: string;
  MakePublic?: boolean;
  Persist?: boolean;
  Bucket?: string;
  ExpiresInSeconds?: number;
  Upsert?: boolean;
};

type SignedUrlBody = {
  Path: string;
  Bucket?: string;
  ExpiresInSeconds?: number;
};

type DeleteBody = {
  Scope?: string;
  EntityId?: string;
  Path: string;
  Bucket?: string;
  ClearPersistedLink?: boolean;
};

@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private readonly supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  private readonly supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  private readonly defaultBucket = process.env.SUPABASE_STORAGE_BUCKET || 'collexionis';
  private readonly maxUploadBytes = Number(process.env.MAX_UPLOAD_BYTES || 20 * 1024 * 1024);
  private readonly defaultSignedUrlExpiration = Number(process.env.SUPABASE_STORAGE_SIGNED_URL_EXPIRATION || 3600);
  private readonly scopeToBucketMap: Record<string, string> = {
    wikiPublisherSuggestionLogo: 'profile-images',
    avatar: 'profile-images',
    profileAvatar: 'profile-images',
    profileAvatarByAuthUser: 'profile-images',
    organizationLogo: 'profile-images',
    organizationBanner: 'profile-images',
    wikiCollectionSuggestionImage: 'collection-images',
    wikiCollectionTagSuggestionImage: 'collection-images',
    wikiCollectionTypeSuggestionIcon: 'collection-images',
    collectionImage: 'collection-images',
    collectionThumbnail: 'collection-images',
    wikiItemSuggestionImage: 'item-images',
    itemImage: 'item-images',
    wikiItemVersionSuggestionImage: 'item-version-images',
    itemVersionImage: 'item-version-images',
    userCollectionMedia: 'inventory-images',
    userItemMedia: 'inventory-images',
    userItemVersionMedia: 'inventory-images',
  };
  private readonly configuredBuckets = Array.from(
    new Set(
      [
        this.defaultBucket,
        ...(process.env.SUPABASE_STORAGE_BUCKETS || '')
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean),
      ].filter(Boolean),
    ),
  );
  private readonly ensuredBuckets = new Set<string>();

  private readonly dbPool: Pool | null = (() => {
    const dbConnectionString = process.env.DATABASE_URL_SESSION || process.env.DATABASE_URL;
    if (!dbConnectionString) return null;
    return new Pool({
      connectionString: dbConnectionString,
      ssl: process.env.PGSSLMODE === 'no-verify' ? { rejectUnauthorized: false } : undefined,
    });
  })();

  private readonly scopeToPersistenceMap: Record<string, { table: string; idColumn: string; urlColumn: string }> = {
    avatar: { table: 'Profile', idColumn: 'id', urlColumn: 'avatarUrl' },
    profileAvatar: { table: 'Profile', idColumn: 'id', urlColumn: 'avatarUrl' },
    profileAvatarByAuthUser: { table: 'Profile', idColumn: 'authUserId', urlColumn: 'avatarUrl' },
    organizationLogo: { table: 'Organization', idColumn: 'id', urlColumn: 'logoUrl' },
    organizationBanner: { table: 'OrganizationProfile', idColumn: 'id', urlColumn: 'bannerUrl' },
    collectionImage: { table: 'Collection', idColumn: 'id', urlColumn: 'imageUrl' },
    collectionThumbnail: { table: 'Collection', idColumn: 'id', urlColumn: 'thumbnailUrl' },
    itemImage: { table: 'Item', idColumn: 'id', urlColumn: 'imageUrl' },
    itemVersionImage: { table: 'ItemVersion', idColumn: 'id', urlColumn: 'imageUrl' },
    userCollectionMedia: { table: 'UserCollection', idColumn: 'Id', urlColumn: 'StorageReference' },
    userItemMedia: { table: 'UserItem', idColumn: 'Id', urlColumn: 'StorageReference' },
    userItemVersionMedia: { table: 'UserItemVersion', idColumn: 'Id', urlColumn: 'StorageReference' },
  };

  constructor(private readonly storageAuthService: StorageAuthService) {}

  getDefaultBucket(): string {
    return this.defaultBucket;
  }

  getInternalAuthSummary(): string {
    return this.storageAuthService.getInternalAuthSummary();
  }

  isStorageConfigured(): boolean {
    return Boolean(this.supabaseUrl && this.supabaseServiceRoleKey);
  }

  isDbConfigured(): boolean {
    return Boolean(this.dbPool);
  }

  getDocs() {
    return {
      service: 'storage',
      endpoints: {
        upload: 'POST /api/storage/upload',
        signedUrl: 'POST /api/storage/signed-url',
        publicUrl: 'POST /api/storage/public-url',
        delete: 'POST /api/storage/delete',
      },
      authPolicy: {
        protectedEndpoints: [
          'POST /api/storage/upload',
          'POST /api/storage/signed-url',
          'POST /api/storage/public-url',
          'POST /api/storage/delete',
        ],
        acceptedAuth: [
          'x-system-key / x-system-api-key / x-service-token',
          'Authorization: Bearer <SUPABASE_JWT_SECRET signed JWT>',
        ],
      },
      scopes: Object.keys(this.scopeToPersistenceMap),
    };
  }

  getRootStatus() {
    return {
      service: 'storage',
      message: 'Storage service running',
    };
  }

  assertAuthorized(headers: Record<string, string | string[] | undefined>) {
    this.storageAuthService.assertAuthorized(headers);
  }

  async getPublicUrl(body: SignedUrlBody) {
    if (!body.Path) {
      throw new BadRequestException('path is required');
    }
    const bucket = body.Bucket || this.defaultBucket;
    return {
      Bucket: bucket,
      Path: body.Path,
      PublicUrl: this.createPublicUrl(bucket, body.Path),
    };
  }

  async getSignedUrl(body: SignedUrlBody) {
    if (!body.Path) {
      throw new BadRequestException('path is required');
    }
    const bucket = body.Bucket || this.defaultBucket;
    const expiresInSeconds = body.ExpiresInSeconds || this.defaultSignedUrlExpiration;
    const signedUrl = await this.createSignedUrl(bucket, body.Path, expiresInSeconds);
    return {
      Bucket: bucket,
      Path: body.Path,
      ExpiresInSeconds: expiresInSeconds,
      SignedUrl: signedUrl,
    };
  }

  async upload(body: UploadBody) {
    const filePayload = body.File || body.Base64;
    if (!filePayload) {
      throw new BadRequestException('file (or base64) is required');
    }

    const mimeType = body.MimeType || 'application/octet-stream';
    const extension = this.extensionFromMimeType(mimeType);
    const bucket = this.resolveBucketForUpload(body.Scope, body.Bucket);
    const rawBase64 = filePayload.replace(/^data:[^;]+;base64,/, '');
    const binary = Buffer.from(rawBase64, 'base64');

    if (!binary.length) {
      throw new BadRequestException('Invalid base64 payload');
    }

    if (Number.isFinite(this.maxUploadBytes) && this.maxUploadBytes > 0 && binary.length > this.maxUploadBytes) {
      throw new PayloadTooLargeException(
        `Image too large: ${binary.length} bytes (max ${this.maxUploadBytes}). Reduce resolution or quality.`,
      );
    }

    const scope = body.Scope || bucket || 'uploads';
    const storagePath = body.Path
      ? this.buildStoragePathFromInput(body.Path, extension)
      : this.buildStoragePath(scope, extension);

    await this.uploadToSupabaseStorage({
      bucket,
      path: storagePath,
      contentType: mimeType,
      data: binary,
      upsert: body.Upsert ?? true,
    });

    const publicUrl = this.createPublicUrl(bucket, storagePath);
    const signedUrl = await this.createSignedUrl(
      bucket,
      storagePath,
      body.ExpiresInSeconds || this.defaultSignedUrlExpiration,
    );

    const shouldPersist = body.Persist ?? true;
    const persisted = shouldPersist && body.EntityId
      ? await this.persistLink(scope, body.EntityId, publicUrl)
      : false;

    return {
      Bucket: bucket,
      Scope: scope,
      StoragePath: storagePath,
      MimeType: mimeType,
      Size: binary.length,
      PublicUrl: body.MakePublic === false ? undefined : publicUrl,
      SignedUrl: signedUrl,
      Persisted: persisted,
    };
  }

  async delete(body: DeleteBody) {
    if (!body.Path) {
      throw new BadRequestException('path is required');
    }

    const bucket = body.Bucket || this.getBucketForScope(body.Scope);
    await this.deleteFromSupabaseStorage(bucket, body.Path);

    let persisted = false;
    const shouldClear = body.ClearPersistedLink ?? true;
    if (shouldClear && body.Scope && body.EntityId) {
      persisted = await this.persistLink(body.Scope, body.EntityId, null);
    }

    return {
      Success: true,
      Bucket: bucket,
      Path: body.Path,
      ClearedPersistedLink: persisted,
    };
  }

  async onModuleDestroy() {
    if (this.dbPool) {
      await this.dbPool.end();
    }
  }

  async onModuleInit() {
    if (!this.isStorageConfigured()) {
      this.logger.warn('Supabase storage is not fully configured; bucket bootstrap skipped');
      return;
    }

    const skipBootstrap = String(process.env.SUPABASE_STARTUP_HEALTHCHECK || '').toLowerCase() === 'false';
    if (skipBootstrap) {
      this.logger.warn('SUPABASE_STARTUP_HEALTHCHECK=false; bucket bootstrap deferred');
      return;
    }

    try {
      await this.ensureConfiguredBuckets();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Bucket bootstrap failed at startup (${message}). Service will continue; buckets will be ensured on first use.`,
      );
    }
  }

  private sanitizePathSegment(input: string): string {
    return input
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'file';
  }

  private getScopeFolder(scope: string): string {
    switch (scope) {
      case 'wikiCollectionSuggestionImage':
      case 'avatar':
      case 'profileAvatar':
      case 'profileAvatarByAuthUser':
        return 'avatars';
      case 'wikiPublisherSuggestionLogo':
        return 'publisher-logos';
      case 'organizationLogo':
        return 'organization-logos';
      case 'organizationBanner':
        return 'organization-banners';
      case 'wikiCollectionTagSuggestionImage':
        return 'collection-tags';
      case 'wikiCollectionTypeSuggestionIcon':
        return 'collection-types';
      case 'collectionImage':
      case 'collectionThumbnail':
        return 'collections';
      case 'wikiItemSuggestionImage':
      case 'itemImage':
        return 'items';
      case 'wikiItemVersionSuggestionImage':
      case 'itemVersionImage':
        return 'item-versions';
      case 'userCollectionMedia':
        return 'user-collections';
      case 'userItemMedia':
        return 'user-items';
      case 'userItemVersionMedia':
        return 'user-item-versions';
      default:
        return this.sanitizePathSegment(scope);
    }
  }

  private resolveBucketForUpload(scope?: string, requestedBucket?: string): string {
    const normalizedScope = String(scope || '').trim();
    const normalizedRequestedBucket = String(requestedBucket || '').trim();
    const mappedBucket = normalizedScope ? this.scopeToBucketMap[normalizedScope] : undefined;

    if (mappedBucket) {
      if (normalizedRequestedBucket && normalizedRequestedBucket !== mappedBucket) {
        this.logger.warn(
          `Ignoring requested bucket \"${normalizedRequestedBucket}\" for scope \"${normalizedScope}\"; using mapped bucket \"${mappedBucket}\"`,
        );
      }
      return mappedBucket;
    }

    return normalizedRequestedBucket || this.defaultBucket;
  }

  private getBucketForScope(scope?: string): string {
    return this.resolveBucketForUpload(scope);
  }

  private buildStoragePath(scope: string, extension: string): string {
    const scopeFolder = this.getScopeFolder(scope);
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');
    const safeExtension = this.sanitizePathSegment(extension || 'bin');
    const objectId = randomUUID();

    return `${scopeFolder}/${year}/${month}/${day}/${objectId}.${safeExtension}`;
  }

  private buildStoragePathFromInput(inputPath: string, extension: string): string {
    const normalized = inputPath
      .split('/')
      .map((segment) => this.sanitizePathSegment(segment))
      .filter(Boolean)
      .join('/');

    if (!normalized) {
      return this.buildStoragePath('uploads', extension);
    }

    const hasExtension = /\.[a-zA-Z0-9]+$/.test(normalized);
    return hasExtension ? normalized : `${normalized}.${this.sanitizePathSegment(extension || 'bin')}`;
  }

  private extensionFromMimeType(mimeType?: string): string {
    if (!mimeType) return 'bin';
    if (mimeType.includes('jpeg')) return 'jpg';
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('gif')) return 'gif';
    if (mimeType.includes('svg')) return 'svg';
    if (mimeType.includes('heic')) return 'heic';
    const [, subtype] = mimeType.split('/');
    return this.sanitizePathSegment(subtype || 'bin');
  }

  private encodeStoragePath(path: string): string {
    return path
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
  }

  private async callSupabaseStorage<T>(path: string, init: RequestInit): Promise<T> {
    if (!this.supabaseUrl || !this.supabaseServiceRoleKey) {
      throw new InternalServerErrorException('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
    }

    const response = await fetch(`${this.supabaseUrl}${path}`, {
      ...init,
      headers: {
        apikey: this.supabaseServiceRoleKey,
        Authorization: `Bearer ${this.supabaseServiceRoleKey}`,
        ...(init.headers || {}),
      },
    });

    const raw = await response.text();
    const data = this.parseSupabasePayload(raw);

    if (!response.ok) {
      const message = this.extractSupabaseErrorMessage(data) || response.statusText;
      throw new InternalServerErrorException(`Supabase storage error (${response.status}): ${message}`);
    }

    return data as T;
  }

  private parseSupabasePayload(raw: string): unknown {
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return { raw };
    }
  }

  private extractSupabaseErrorMessage(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const objectPayload = payload as Record<string, unknown>;
    if (typeof objectPayload.message === 'string') {
      return objectPayload.message;
    }

    if (typeof objectPayload.error === 'string') {
      return objectPayload.error;
    }

    return null;
  }

  private async ensureConfiguredBuckets(): Promise<void> {
    for (const bucket of this.configuredBuckets) {
      await this.ensureBucketExists(bucket);
    }
  }

  private async ensureBucketExists(bucket: string): Promise<void> {
    const normalizedBucket = bucket.trim();
    if (!normalizedBucket || this.ensuredBuckets.has(normalizedBucket)) {
      return;
    }

    const buckets = await this.listBuckets();
    const exists = buckets.some((entry) => entry.id === normalizedBucket || entry.name === normalizedBucket);

    if (!exists) {
      await this.createBucket(normalizedBucket);
      this.logger.log(`Created missing Supabase bucket: ${normalizedBucket}`);
    }

    this.ensuredBuckets.add(normalizedBucket);
  }

  private async listBuckets(): Promise<Array<{ id?: string; name?: string }>> {
    const payload = await this.callSupabaseStorage<Array<{ id?: string; name?: string }>>('/storage/v1/bucket', {
      method: 'GET',
    });

    return Array.isArray(payload) ? payload : [];
  }

  private async createBucket(bucket: string): Promise<void> {
    await this.callSupabaseStorage('/storage/v1/bucket', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: true,
      }),
    });
  }

  private async uploadToSupabaseStorage(params: {
    bucket: string;
    path: string;
    contentType: string;
    data: Buffer;
    upsert: boolean;
  }): Promise<void> {
    await this.ensureBucketExists(params.bucket);

    await this.callSupabaseStorage(`/storage/v1/object/${encodeURIComponent(params.bucket)}/${this.encodeStoragePath(params.path)}`, {
      method: 'POST',
      body: new Uint8Array(params.data),
      headers: {
        'Content-Type': params.contentType,
        'x-upsert': String(params.upsert),
        'cache-control': '3600',
      },
    });
  }

  private async deleteFromSupabaseStorage(bucket: string, path: string): Promise<void> {
    await this.callSupabaseStorage(`/storage/v1/object/${encodeURIComponent(bucket)}/${this.encodeStoragePath(path)}`, {
      method: 'DELETE',
    });
  }

  private async createSignedUrl(bucket: string, path: string, expiresInSeconds: number): Promise<string> {
    const payload = await this.callSupabaseStorage<{ signedURL?: string; signedUrl?: string }>(
      `/storage/v1/object/sign/${encodeURIComponent(bucket)}/${this.encodeStoragePath(path)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
      },
    );

    const signedRelativeUrl = payload?.signedURL || payload?.signedUrl;
    if (!signedRelativeUrl || typeof signedRelativeUrl !== 'string') {
      throw new InternalServerErrorException('Unable to generate signed URL');
    }

    if (signedRelativeUrl.startsWith('http')) {
      return signedRelativeUrl;
    }

    const normalizedPath = signedRelativeUrl.startsWith('/') ? signedRelativeUrl : `/${signedRelativeUrl}`;

    if (normalizedPath.startsWith('/storage/')) {
      return `${this.supabaseUrl}${normalizedPath}`;
    }

    if (normalizedPath.startsWith('/object/')) {
      return `${this.supabaseUrl}/storage/v1${normalizedPath}`;
    }

    return `${this.supabaseUrl}/storage/v1${normalizedPath}`;
  }

  private createPublicUrl(bucket: string, path: string): string {
    return `${this.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${this.encodeStoragePath(path)}`;
  }

  private async persistLink(scope: string, entityId: string, url: string | null): Promise<boolean> {
    if (!this.dbPool) {
      return false;
    }

    // CRITICAL: Strict validation to prevent SQL injection via scope parameter
    const allowedScopes = Object.keys(this.scopeToPersistenceMap);
    if (!scope || !allowedScopes.includes(scope)) {
      this.logger.warn(`persistLink: Invalid scope '${scope}'. Allowed: ${allowedScopes.join(', ')}`);
      return false;
    }

    const config = this.scopeToPersistenceMap[scope];
    if (!config) {
      this.logger.warn(`persistLink: Scope '${scope}' not in map after validation (race condition)`);
      return false;
    }

    // Additional validation: Ensure table and column names are still as expected
    // This guards against object pollution or modification attacks
    if (!config.table || !config.idColumn || !config.urlColumn) {
      this.logger.error(`persistLink: Invalid configuration for scope '${scope}'`);
      return false;
    }

    // Use parameterized query with identifiers as literals (safe because whitelist is static)
    const query = `UPDATE "${config.table}" SET "${config.urlColumn}" = $1 WHERE "${config.idColumn}" = $2`;
    try {
      const result = await this.dbPool.query(query, [url, entityId]);
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`persistLink: Database error for scope '${scope}': ${message}`);
      return false;
    }
  }
}
