export interface StoragePublicUrlRequest {
  path: string;
  bucket?: string;
}

export interface StorageSignedUrlRequest {
  path: string;
  bucket?: string;
  expiresInSeconds?: number;
}

export interface StorageUploadRequest {
  scope?: string;
  file?: string;
  base64?: string;
  entityId?: string;
  userId?: string;
  fileName?: string;
  mimeType?: string;
  makePublic?: boolean;
  persist?: boolean;
  bucket?: string;
  path?: string;
  expiresInSeconds?: number;
  upsert?: boolean;
}

export interface StorageDeleteRequest {
  scope?: string;
  entityId?: string;
  path: string;
  bucket?: string;
  clearPersistedLink?: boolean;
}

export interface StorageUploadResponse {
  bucket: string;
  scope: string;
  storagePath: string;
  mimeType: string;
  size: number;
  publicUrl?: string;
  signedUrl?: string;
  persisted: boolean;
}

export interface StoragePublicUrlResponse {
  bucket: string;
  path: string;
  publicUrl: string;
}

export interface StorageSignedUrlResponse {
  bucket: string;
  path: string;
  expiresInSeconds: number;
  signedUrl: string;
}

export interface StorageDeleteResponse {
  success: boolean;
  path: string;
  bucket: string;
  clearedPersistedLink?: boolean;
}

export const __storage_contract_marker = true;
