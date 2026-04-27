import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import type {
  StorageDeleteRequest,
  StoragePublicUrlRequest,
  StorageSignedUrlRequest,
  StorageUploadRequest,
} from '@collexionis/lib';

export class PublicUrlRequestDto implements StoragePublicUrlRequest {
  @IsString()
  path!: string;

  @IsOptional()
  @IsString()
  bucket?: string;
}

export class SignedUrlRequestDto implements StorageSignedUrlRequest {
  @IsString()
  path!: string;

  @IsOptional()
  @IsString()
  bucket?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86400)
  expiresInSeconds?: number;
}

export class UploadRequestDto implements StorageUploadRequest {
  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsString()
  file?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsString()
  base64?: string;

  @IsOptional()
  @IsBoolean()
  makePublic?: boolean;

  @IsOptional()
  @IsBoolean()
  persist?: boolean;

  @IsOptional()
  @IsString()
  bucket?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86400)
  expiresInSeconds?: number;

  @IsOptional()
  @IsBoolean()
  upsert?: boolean;
}

export class DeleteRequestDto implements StorageDeleteRequest {
  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsString()
  path!: string;

  @IsOptional()
  @IsString()
  bucket?: string;

  @IsOptional()
  @IsBoolean()
  clearPersistedLink?: boolean;
}
