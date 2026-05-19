import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import type {
  StorageDeleteRequest,
  StoragePublicUrlRequest,
  StorageSignedUrlRequest,
  StorageUploadRequest,
} from '@collexionis/lib';

export class PublicUrlRequestDto implements StoragePublicUrlRequest {
  @IsString()
  Path!: string;

  @IsOptional()
  @IsString()
  Bucket?: string;
}

export class SignedUrlRequestDto implements StorageSignedUrlRequest {
  @IsString()
  Path!: string;

  @IsOptional()
  @IsString()
  Bucket?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86400)
  ExpiresInSeconds?: number;
}

export class UploadRequestDto implements StorageUploadRequest {
  @IsOptional()
  @IsString()
  Scope?: string;

  @IsOptional()
  @IsString()
  File?: string;

  @IsOptional()
  @IsString()
  EntityId?: string;

  @IsOptional()
  @IsString()
  UserId?: string;

  @IsOptional()
  @IsString()
  Path?: string;

  @IsOptional()
  @IsString()
  FileName?: string;

  @IsOptional()
  @IsString()
  MimeType?: string;

  @IsOptional()
  @IsString()
  Base64?: string;

  @IsOptional()
  @IsBoolean()
  MakePublic?: boolean;

  @IsOptional()
  @IsBoolean()
  Persist?: boolean;

  @IsOptional()
  @IsString()
  Bucket?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86400)
  ExpiresInSeconds?: number;

  @IsOptional()
  @IsBoolean()
  Upsert?: boolean;
}

export class DeleteRequestDto implements StorageDeleteRequest {
  @IsOptional()
  @IsString()
  Scope?: string;

  @IsOptional()
  @IsString()
  EntityId?: string;

  @IsString()
  Path!: string;

  @IsOptional()
  @IsString()
  Bucket?: string;

  @IsOptional()
  @IsBoolean()
  ClearPersistedLink?: boolean;
}
