export interface StoragePublicUrlRequest {
  Path: string;
  Bucket?: string;
}

export interface StorageSignedUrlRequest {
  Path: string;
  Bucket?: string;
  ExpiresInSeconds?: number;
}

export interface StorageUploadRequest {
  Scope?: string;
  File?: string;
  Base64?: string;
  EntityId?: string;
  UserId?: string;
  FileName?: string;
  MimeType?: string;
  MakePublic?: boolean;
  Persist?: boolean;
  Bucket?: string;
  Path?: string;
  ExpiresInSeconds?: number;
  Upsert?: boolean;
}

export interface StorageDeleteRequest {
  Scope?: string;
  EntityId?: string;
  Path: string;
  Bucket?: string;
  ClearPersistedLink?: boolean;
}

export interface StorageUploadResponse {
  Bucket: string;
  Scope: string;
  StoragePath: string;
  MimeType: string;
  Size: number;
  PublicUrl?: string;
  SignedUrl?: string;
  Persisted: boolean;
}

export interface StoragePublicUrlResponse {
  Bucket: string;
  Path: string;
  PublicUrl: string;
}

export interface StorageSignedUrlResponse {
  Bucket: string;
  Path: string;
  ExpiresInSeconds: number;
  SignedUrl: string;
}

export interface StorageDeleteResponse {
  Success: boolean;
  Path: string;
  Bucket: string;
  ClearedPersistedLink?: boolean;
}

export const __storage_contract_marker = true;
