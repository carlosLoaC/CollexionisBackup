import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';

/**
 * CHAT Domain DTOs - Transaction Guide Negotiation Flows
 */

export class SubmitRankingDto {
  /**
   * Ordered list of option values from most preferred (index 0) to least.
   * e.g. ["PRESENCIAL", "ENVIO"] or ["NORTE", "SUR", "ORIENTE", "OCCIDENTE"]
   */
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  rankings: string[];

  /** Submitter's current GPS latitude (used for zone scoring in MEETING_ZONE step) */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  geoLat?: number;

  /** Submitter's current GPS longitude (used for zone scoring in MEETING_ZONE step) */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  geoLng?: number;
}

export class SendChatMessageDto {
  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MaxLength(2000)
  text: string;
}

export class SubmitDayStatusDto {
  /**
   * EN_CAMINO | NO_PUEDO_ASISTIR | EN_EL_LUGAR
   */
  @ApiProperty({ enum: ['EN_CAMINO', 'NO_PUEDO_ASISTIR', 'EN_EL_LUGAR'] })
  @IsString()
  status: string;
}

export class SubmitDeliveryConfirmationDto {
  /**
   * ENTREGADO (initiator) | RECIBIDO (counterparty)
   */
  @ApiProperty({ enum: ['ENTREGADO', 'RECIBIDO'] })
  @IsString()
  confirmation: string;
}

export class ChatMessagesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  @Type(() => Number)
  limit?: number;
}

/**
 * FRIENDS Domain DTOs
 */

export class AddFriendDto {
  @ApiProperty()
  @IsString()
  targetActorId: string;
}

export class RemoveFriendDto {
  @ApiProperty()
  @IsString()
  friendshipId: string;
}

/**
 * CLANS Domain DTOs
 */

export class CreateClanDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class JoinClanDto {
  @ApiProperty()
  @IsString()
  clanId: string;
}

/**
 * POSTS Domain DTOs
 */

export class CreatePostDto {
  @ApiProperty()
  @IsString()
  @MaxLength(5000)
  content: string;

  @ApiProperty({ enum: ['TEXT', 'IMAGE', 'VIDEO'] })
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  videoUrl?: string;
}
