import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import {
  ContentReportEntityType,
  ContentReportReason,
  ContentReportStatus,
} from '../enums/content-report.enum';

export class CreateContentReportDto {
  @ApiProperty({ enum: ContentReportEntityType })
  @IsEnum(ContentReportEntityType)
  EntityType!: ContentReportEntityType;

  @ApiProperty()
  @IsUUID()
  EntityId!: string;

  @ApiProperty({ enum: ContentReportReason })
  @IsEnum(ContentReportReason)
  Reason!: ContentReportReason;

  @ApiPropertyOptional({ enum: ContentReportEntityType })
  @IsOptional()
  @IsEnum(ContentReportEntityType)
  OriginalEntityType?: ContentReportEntityType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  OriginalEntityId?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  Description?: string;
}

export class ContentReportResponseDto {
  @ApiProperty()
  Id!: string;

  @ApiProperty({ enum: ContentReportEntityType })
  EntityType!: ContentReportEntityType;

  @ApiProperty()
  EntityId!: string;

  @ApiProperty()
  ReporterActorId!: string;

  @ApiProperty({ enum: ContentReportReason })
  Reason!: ContentReportReason;

  @ApiPropertyOptional({ enum: ContentReportEntityType })
  OriginalEntityType?: ContentReportEntityType | null;

  @ApiPropertyOptional()
  OriginalEntityId?: string | null;

  @ApiPropertyOptional()
  Description?: string | null;

  @ApiProperty({ enum: ContentReportStatus })
  Status!: ContentReportStatus;

  @ApiProperty()
  AggregateCount!: number;

  @ApiPropertyOptional()
  ResolvedAt?: string | null;

  @ApiPropertyOptional()
  ResolvedByActorId?: string | null;

  @ApiPropertyOptional()
  ResolutionNotes?: string | null;

  @ApiProperty()
  CreatedAt!: string;

  @ApiProperty()
  UpdatedAt!: string;
}
