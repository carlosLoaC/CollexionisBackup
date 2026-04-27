import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ListSystemSettingsQueryDto {
  @ApiPropertyOptional({ description: 'Filter by category' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: 'Filter by key prefix, e.g. wiki.similarity' })
  @IsOptional()
  @IsString()
  keyPrefix?: string;

  @ApiPropertyOptional({ description: 'Free text over key, description and value' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Page size', default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class SaveSystemSettingDto {
  @ApiProperty({ description: 'Raw string value, can contain serialized JSON' })
  @IsString()
  @MinLength(1)
  value!: string;

  @ApiPropertyOptional({ description: 'Human-readable description' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ description: 'Category/group label' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  category?: string;

  @ApiPropertyOptional({ description: 'Actor/system identifier responsible for the change' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  updatedBy?: string;
}

export class UpdateSystemSettingDto {
  @ApiPropertyOptional({ description: 'Raw string value, can contain serialized JSON' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  value?: string;

  @ApiPropertyOptional({ description: 'Human-readable description' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ description: 'Category/group label' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  category?: string;

  @ApiPropertyOptional({ description: 'Actor/system identifier responsible for the change' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  updatedBy?: string;
}

export class BulkSystemSettingEntryDto extends SaveSystemSettingDto {
  @ApiProperty({ description: 'Unique setting key', example: 'wiki.similarity.threshold.auto_approve_max' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  key!: string;
}

export class BulkUpsertSystemSettingsDto {
  @ApiProperty({ type: () => [BulkSystemSettingEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BulkSystemSettingEntryDto)
  settings!: BulkSystemSettingEntryDto[];
}

export class SystemSettingResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  key!: string;

  @ApiProperty()
  value!: string;

  @ApiPropertyOptional()
  description?: string | null;

  @ApiPropertyOptional()
  category?: string | null;

  @ApiPropertyOptional()
  updatedBy?: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
