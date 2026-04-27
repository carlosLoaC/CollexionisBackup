import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsEnum,
    IsInt,
    IsNumber,
    IsObject,
    IsOptional,
    IsString,
    IsUUID,
    Length,
    Max,
    Min,
    ValidateNested
} from 'class-validator';
import { Rarity } from '../enums/rarity.enum';
import {
    ContainerType,
    MetadataType,
    NumberingType,
    SuggestionStatus,
} from '../enums/wiki.enums';
import { CatalogImageInputDto } from './image.dto';

// =====================================================
// PUBLISHER DTOs
// =====================================================

export class CreatePublisherDto {
  @ApiProperty()
  @IsUUID()
  organizationId: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  legalName?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  foundedYear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdatePublisherDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  foundedYear?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  verifiedStatus?: boolean;
}

export class ApprovePublisherDto {
  @ApiProperty()
  @IsUUID()
  approvedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoMerge?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  mergeIntoId?: string;
}

export class RejectPublisherDto {
  @ApiProperty()
  @IsUUID()
  rejectedBy: string;

  @ApiProperty()
  @IsString()
  rejectionReason: string;
}

// =====================================================
// COLLECTION TYPE DTOs
// =====================================================

export class CreateCollectionTypeDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  name: string;

  @ApiProperty()
  @IsString()
  @Length(1, 100)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ enum: MetadataType })
  @IsEnum(MetadataType)
  metadataType: MetadataType;

  @ApiProperty()
  @IsObject()
  metadataSchema: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  supportsContainer?: boolean;

  @ApiPropertyOptional({ enum: ContainerType })
  @IsOptional()
  @IsEnum(ContainerType)
  defaultContainerType?: ContainerType;

  @ApiPropertyOptional({ enum: NumberingType })
  @IsOptional()
  @IsEnum(NumberingType)
  defaultNumberingType?: NumberingType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdateCollectionTypeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadataSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  supportsContainer?: boolean;

  @ApiPropertyOptional({ enum: ContainerType })
  @IsOptional()
  @IsEnum(ContainerType)
  defaultContainerType?: ContainerType;

  @ApiPropertyOptional({ enum: NumberingType })
  @IsOptional()
  @IsEnum(NumberingType)
  defaultNumberingType?: NumberingType;
}

// =====================================================
// COLLECTION TAG DTOs
// =====================================================

export class CreateCollectionTagDto {
  @ApiProperty()
  @IsString()
  @Length(1, 200)
  name: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentTagId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  collectionTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdateCollectionTagDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentTagId?: string;
}

// =====================================================
// COLLECTION DTOs
// =====================================================

export class CreateCollectionDto {
  @ApiProperty()
  @IsUUID()
  collectionTypeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  publisherId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  collectionTagId?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 300)
  name: string;

  @ApiProperty()
  @IsString()
  @Length(1, 300)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  officialUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  edition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  series?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasNumbering?: boolean;

  @ApiPropertyOptional({ enum: NumberingType })
  @IsOptional()
  @IsEnum(NumberingType)
  numberingType?: NumberingType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasContainer?: boolean;

  @ApiPropertyOptional({ enum: ContainerType })
  @IsOptional()
  @IsEnum(ContainerType)
  containerType?: ContainerType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  containerCapacity?: number;

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  releaseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  discontinuedDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLimitedEdition?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  totalPrintRun?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({ description: 'ID del usuario que sugiere la colección' })
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdateCollectionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 300)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  officialUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  edition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// =====================================================
// ITEM DTOs
// =====================================================

export class CreateItemDto {
  @ApiProperty()
  @IsUUID()
  collectionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 50)
  number?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 300)
  name: string;

  @ApiProperty()
  @IsString()
  @Length(1, 300)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  position?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  subset?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  totalPrintRun?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isChase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isError?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdateItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 300)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  position?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  subset?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isChase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isError?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// =====================================================
// ITEM VERSION DTOs
// =====================================================

export class CreateItemVersionDto {
  @ApiProperty()
  @IsUUID()
  itemId: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  versionName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  versionCode?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 300)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  distinguishingFeatures?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  colorVariant?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  finish?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  serialNumbered?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  serialRange?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  totalPrintRun?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isChase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isError?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAutographed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isGraded?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  suggestedBy?: string;
}

export class UpdateItemVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  versionName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Convenience override for the intended primary catalog image URL' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  distinguishingFeatures?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  colorVariant?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  finish?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMinPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedMaxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedAvgPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isChase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isError?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAutographed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isGraded?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// =====================================================
// GENERIC SUGGESTION FLOW DTOs
// =====================================================

export class ApproveSuggestionDto {
  @ApiProperty()
  @IsUUID()
  approvedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoMerge?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  mergeIntoId?: string;
}

export class RejectSuggestionDto {
  @ApiProperty()
  @IsUUID()
  rejectedBy: string;

  @ApiProperty()
  @IsString()
  @Length(1, 1000)
  rejectionReason: string;
}

export class SimilarityMatchDto {
  @ApiProperty()
  @IsUUID()
  entityId: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  score: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

// =====================================================
// SEARCH & FILTER DTOs
// =====================================================

export class SearchWikiDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  query?: string;

  @ApiPropertyOptional({ enum: SuggestionStatus })
  @IsOptional()
  @IsEnum(SuggestionStatus)
  status?: SuggestionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc';
}

export class SearchCollectionsDto extends SearchWikiDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  collectionTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  publisherId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tagId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  year?: number;

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;
}

export class SearchItemsDto extends SearchWikiDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  collectionId?: string;

  @ApiPropertyOptional({ enum: Rarity })
  @IsOptional()
  @IsEnum(Rarity)
  rarity?: Rarity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isChase?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;
}
