import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsObject, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { GovernanceEntityType, GovernanceSuggestionStatus, GovernanceVoteType } from '../enums/governance.enum';

// ============================================================================
// CREATE SUGGESTION DTO
// ============================================================================

/**
 * DTO for creating a new governance suggestion.
 * Used when a user proposes a change to any governed entity.
 */
export class CreateGovernanceSuggestionDto {
  @ApiProperty({
    enum: GovernanceEntityType,
    description: 'Type of entity being suggested',
    example: 'COLLECTION',
  })
  @IsEnum(GovernanceEntityType)
  EntityType: GovernanceEntityType;

  @ApiProperty({
    description: 'Table name in database',
    example: 'Collection',
    maxLength: 100,
  })
  @IsString()
  @Length(1, 100)
  TableName: string;

  @ApiProperty({
    description: 'Field/column name being modified',
    example: 'name',
    maxLength: 100,
  })
  @IsString()
  @Length(1, 100)
  FieldName: string;

  @ApiProperty({
    description: 'Identifier of the entity being modified',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @Length(1, 120)
  EntityId: string;

  @ApiPropertyOptional({
    description: 'Current/old value before the suggestion',
    example: 'Old Collection Name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  OldValue?: string;

  @ApiPropertyOptional({
    description: 'New proposed value',
    example: 'New Collection Name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  NewValue?: string;

  @ApiPropertyOptional({
    description: 'Structured payload for complex operations like gallery updates',
  })
  @IsOptional()
  @IsObject()
  Payload?: Record<string, unknown>;
}

// ============================================================================
// CREATE VOTE DTO
// ============================================================================

/**
 * DTO for voting on a suggestion
 */
export class CreateGovernanceVoteDto {
  @ApiProperty({
    enum: GovernanceVoteType,
    description: 'Vote direction: APPROVE or REJECT',
    example: 'APPROVE',
  })
  @IsEnum(GovernanceVoteType)
  VoteType: GovernanceVoteType;

  @ApiPropertyOptional({
    description: 'Optional reasoning or comment for the vote',
    example: 'The name is too generic',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  Reasoning?: string;
}

// ============================================================================
// SUGGESTION RESPONSE DTO
// ============================================================================

/**
 * Vote summary included in suggestion response
 */
export class VoteSummaryDto {
  Approve: number;
  Reject: number;
  Total: number;
  UserVoted?: boolean;
  UserVoteType?: GovernanceVoteType;
}

/**
 * Response DTO for a governance suggestion
 */
export class GovernanceSuggestionResponseDto {
  Id: string;
  EntityType: GovernanceEntityType;
  TableName: string;
  FieldName: string;
  EntityId: string;
  OldValue?: string;
  NewValue?: string;
  Payload?: Record<string, unknown>;
  ProposedBy: string;
  CreatedAt: Date;
  ClosedAt?: Date;
  Status: GovernanceSuggestionStatus;
  Votes: VoteSummaryDto;
  ReasonRejection?: string;
  AppliedAt?: Date;
}

/**
 * Response DTO for a governance vote
 */
export class GovernanceVoteResponseDto {
  Id: string;
  SuggestionId: string;
  VoterId: string;
  VoteType: GovernanceVoteType;
  Reasoning?: string;
  VotedAt: Date;
}

// ============================================================================
// LIST QUERIES DTO
// ============================================================================

/**
 * Query DTO for listing suggestions with filters
 */
export class ListGovernanceSuggestionsQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by entity type',
    enum: GovernanceEntityType,
  })
  @IsOptional()
  @IsEnum(GovernanceEntityType)
  EntityType?: GovernanceEntityType;

  @ApiPropertyOptional({
    description: 'Filter by suggestion status',
    enum: GovernanceSuggestionStatus,
  })
  @IsOptional()
  @IsEnum(GovernanceSuggestionStatus)
  Status?: GovernanceSuggestionStatus;

  @ApiPropertyOptional({
    description: 'Filter by proposer actor ID',
  })
  @IsOptional()
  @IsUUID()
  ProposedBy?: string;

  @ApiPropertyOptional({
    description: 'Page number (default: 1)',
  })
  @IsOptional()
  @IsString()
  Page?: string;

  @ApiPropertyOptional({
    description: 'Items per page (default: 20, max: 100)',
  })
  @IsOptional()
  @IsString()
  Limit?: string;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: ['CreatedAt', 'VotesApprove', 'Status'],
  })
  @IsOptional()
  @IsString()
  SortBy?: string;

  @ApiPropertyOptional({
    description: 'Sort direction',
    enum: ['ASC', 'DESC'],
  })
  @IsOptional()
  @IsString()
  SortOrder?: 'ASC' | 'DESC';
}

// ============================================================================
// NOTIFICATIONS DTO
// ============================================================================

/**
 * Response DTO for a governance notification
 */
export class GovernanceNotificationResponseDto {
  Id: string;
  SuggestionId: string;
  RecipientId: string;
  Type: string;
  Status: string;
  Title: string;
  Body?: string;
  ActionUrl?: string;
  CreatedAt: Date;
  ReadAt?: Date;
  ArchivedAt?: Date;
}

export class ListGovernanceNotificationsQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by notification status',
    enum: ['UNREAD', 'READ', 'ARCHIVED'],
  })
  @IsOptional()
  @IsString()
  Status?: string;

  @ApiPropertyOptional({ description: 'Page number (default: 1)' })
  @IsOptional()
  @IsString()
  Page?: string;

  @ApiPropertyOptional({ description: 'Items per page (default: 20, max: 100)' })
  @IsOptional()
  @IsString()
  Limit?: string;
}

export class UpdateGovernanceNotificationStatusDto {
  @ApiProperty({
    description: 'Target notification status',
    enum: ['READ', 'ARCHIVED'],
  })
  @IsString()
  Status: string;
}
