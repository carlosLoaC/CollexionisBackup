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
  entityType: GovernanceEntityType;

  @ApiProperty({
    description: 'Table name in database',
    example: 'Collection',
    maxLength: 100,
  })
  @IsString()
  @Length(1, 100)
  tableName: string;

  @ApiProperty({
    description: 'Field/column name being modified',
    example: 'name',
    maxLength: 100,
  })
  @IsString()
  @Length(1, 100)
  fieldName: string;

  @ApiProperty({
    description: 'Identifier of the entity being modified',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @Length(1, 120)
  entityId: string;

  @ApiPropertyOptional({
    description: 'Current/old value before the suggestion',
    example: 'Old Collection Name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  oldValue?: string;

  @ApiPropertyOptional({
    description: 'New proposed value',
    example: 'New Collection Name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  newValue?: string;

  @ApiPropertyOptional({
    description: 'Structured payload for complex operations like gallery updates',
  })
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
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
  voteType: GovernanceVoteType;

  @ApiPropertyOptional({
    description: 'Optional reasoning or comment for the vote',
    example: 'The name is too generic',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reasoning?: string;
}

// ============================================================================
// SUGGESTION RESPONSE DTO
// ============================================================================

/**
 * Vote summary included in suggestion response
 */
export class VoteSummaryDto {
  approve: number;
  reject: number;
  total: number;
  userVoted?: boolean;
  userVoteType?: GovernanceVoteType;
}

/**
 * Response DTO for a governance suggestion
 */
export class GovernanceSuggestionResponseDto {
  id: string;
  entityType: GovernanceEntityType;
  tableName: string;
  fieldName: string;
  entityId: string;
  oldValue?: string;
  newValue?: string;
  payload?: Record<string, unknown>;
  proposedBy: string;
  createdAt: Date;
  closedAt?: Date;
  status: GovernanceSuggestionStatus;
  votes: VoteSummaryDto;
  reasonRejection?: string;
  appliedAt?: Date;
}

/**
 * Response DTO for a governance vote
 */
export class GovernanceVoteResponseDto {
  id: string;
  suggestionId: string;
  voterId: string;
  voteType: GovernanceVoteType;
  reasoning?: string;
  votedAt: Date;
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
  entityType?: GovernanceEntityType;

  @ApiPropertyOptional({
    description: 'Filter by suggestion status',
    enum: GovernanceSuggestionStatus,
  })
  @IsOptional()
  @IsEnum(GovernanceSuggestionStatus)
  status?: GovernanceSuggestionStatus;

  @ApiPropertyOptional({
    description: 'Filter by proposer actor ID',
  })
  @IsOptional()
  @IsUUID()
  proposedBy?: string;

  @ApiPropertyOptional({
    description: 'Page number (default: 1)',
  })
  @IsOptional()
  @IsString()
  page?: string;

  @ApiPropertyOptional({
    description: 'Items per page (default: 20, max: 100)',
  })
  @IsOptional()
  @IsString()
  limit?: string;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: ['createdAt', 'votesApprove', 'status'],
  })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({
    description: 'Sort direction',
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc';
}

// ============================================================================
// NOTIFICATIONS DTO
// ============================================================================

/**
 * Response DTO for a governance notification
 */
export class GovernanceNotificationResponseDto {
  id: string;
  suggestionId: string;
  recipientId: string;
  type: string;
  status: string;
  title: string;
  body?: string;
  actionUrl?: string;
  createdAt: Date;
  readAt?: Date;
  archivedAt?: Date;
}

export class ListGovernanceNotificationsQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by notification status',
    enum: ['UNREAD', 'READ', 'ARCHIVED'],
  })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Page number (default: 1)' })
  @IsOptional()
  @IsString()
  page?: string;

  @ApiPropertyOptional({ description: 'Items per page (default: 20, max: 100)' })
  @IsOptional()
  @IsString()
  limit?: string;
}

export class UpdateGovernanceNotificationStatusDto {
  @ApiProperty({
    description: 'Target notification status',
    enum: ['READ', 'ARCHIVED'],
  })
  @IsString()
  status: string;
}
