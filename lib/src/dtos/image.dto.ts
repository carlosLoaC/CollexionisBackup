import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';

export enum InventoryImageVisibility {
  PUBLIC = 'PUBLIC',
  OWNER_ONLY = 'OWNER_ONLY',
  PRIVATE = 'PRIVATE',
}

export class CatalogImageInputDto {
  @ApiProperty({ description: 'Absolute or signed URL of the image asset' })
  @IsString()
  url: string;

  @ApiPropertyOptional({ description: 'Optional thumbnail or preview URL' })
  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @ApiPropertyOptional({ description: 'Accessible alt text for display surfaces' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  altText?: string;

  @ApiPropertyOptional({ description: 'Human-readable caption for inspectors and galleries' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @ApiPropertyOptional({ description: 'Stable ordering for gallery rendering', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ description: 'Marks this image as the primary display image', default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CatalogImageDto extends CatalogImageInputDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiPropertyOptional()
  createdAt?: Date;

  @ApiPropertyOptional()
  updatedAt?: Date;
}

export class InventoryImageInputDto extends CatalogImageInputDto {
  @ApiPropertyOptional({ enum: InventoryImageVisibility, default: InventoryImageVisibility.PUBLIC })
  @IsOptional()
  @IsEnum(InventoryImageVisibility)
  visibility?: InventoryImageVisibility;

  @ApiPropertyOptional({ description: 'Marks the image as suitable for showcase/public inspectors', default: true })
  @IsOptional()
  @IsBoolean()
  isShowcase?: boolean;
}

export class InventoryImageDto extends InventoryImageInputDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiPropertyOptional()
  createdAt?: Date;

  @ApiPropertyOptional()
  updatedAt?: Date;
}

export class CatalogImageCollectionDto {
  @ApiPropertyOptional({ description: 'Convenience URL for the resolved primary image' })
  @IsOptional()
  @IsString()
  primaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => CatalogImageDto })
  @IsOptional()
  primaryImage?: CatalogImageDto;

  @ApiPropertyOptional({ type: () => [CatalogImageDto] })
  @IsOptional()
  images?: CatalogImageDto[];
}

export class InventoryImageCollectionDto {
  @ApiPropertyOptional({ description: 'Convenience URL for the resolved primary inventory image' })
  @IsOptional()
  @IsString()
  inventoryPrimaryImageUrl?: string;

  @ApiPropertyOptional({ type: () => InventoryImageDto })
  @IsOptional()
  inventoryPrimaryImage?: InventoryImageDto;

  @ApiPropertyOptional({ type: () => [InventoryImageDto] })
  @IsOptional()
  inventoryImages?: InventoryImageDto[];
}

export class CatalogImageArrayInputDto {
  @ApiPropertyOptional({ type: () => [CatalogImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CatalogImageInputDto)
  catalogImages?: CatalogImageInputDto[];
}

export class InventoryImageArrayInputDto {
  @ApiPropertyOptional({ type: () => [InventoryImageInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryImageInputDto)
  inventoryImages?: InventoryImageInputDto[];
}