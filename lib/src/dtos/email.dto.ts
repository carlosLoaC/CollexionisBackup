/**
 * Email DTOs - With Swagger decorators for API documentation
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
    IsArray,
    IsEmail,
    IsEnum,
    IsOptional,
    IsString,
    IsUrl,
} from 'class-validator';
import { EmailType } from '../enums/email-type.enum';

/**
 * SendEmailDto - Generic send email
 */
// Deprecated generic payload removed: we now expose dedicated DTOs per template

/**
 * VerificationEmailDto
 */
export class VerificationEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'Verification code for manual input',
    example: '735920',
  })
  @IsString()
  code!: string;

  @ApiProperty({
    description: 'Verification URL for one-click verification (optional)',
    example: 'https://collexionis.com/verify?token=abc123',
  })
  @IsOptional()
  @IsUrl()
  verificationUrl?: string;

  @ApiPropertyOptional({
    description: 'Expiration window (human readable)',
    example: '15 minutos',
  })
  @IsOptional()
  @IsString()
  expiresIn?: string;
}

/**
 * SendVerificationCodeDto
 * DTO para el endpoint interno `/email/send-verification-code`
 */
export class SendVerificationCodeDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  code!: string;
}

/**
 * WelcomeEmailDto
 */
export class WelcomeEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiPropertyOptional({
    description: 'Actor type (collector, seller, etc.)',
    example: 'collector',
  })
  @IsOptional()
  @IsString()
  actorType?: string;
}

/**
 * WelcomePioneerEmailDto
 */
export class WelcomePioneerEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiPropertyOptional({
    description: 'Whether user explicitly accepted WhatsApp pioneer group invitation',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  includeWhatsAppGroup?: boolean;
}

/**
 * InvitationEmailDto
 */
export class InvitationEmailDto {
  @ApiProperty({
    description: 'Invited user email',
    example: 'newuser@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Name of person who sent the invitation',
    example: 'John Doe',
  })
  @IsString()
  invitedBy!: string;

  @ApiProperty({
    description: 'Actor/Organization name',
    example: 'Collexionis Team',
  })
  @IsString()
  actorName!: string;

  @ApiProperty({
    description: 'Role assigned to the invited user',
    example: 'admin',
  })
  @IsString()
  role!: string;

  @ApiProperty({
    description: 'Invitation token',
    example: 'inv123xyz',
  })
  @IsString()
  token!: string;
}

/**
 * PasswordResetEmailDto
 */
export class PasswordResetEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'One-time reset code the user can input manually',
    example: '482913',
  })
  @IsString()
  code!: string;

  @ApiProperty({
    description: 'Reset URL the user can open directly (optional)',
    example: 'https://collexionis.com/reset?token=abc123',
  })
  @IsOptional()
  @IsUrl()
  resetUrl?: string;

  @ApiPropertyOptional({
    description: 'Expiration window (human readable)',
    example: '15 minutos',
  })
  @IsOptional()
  @IsString()
  expiresIn?: string;
}

/**
 * TransactionCompletedEmailDto
 */
export class TransactionCompletedEmailDto {
  @ApiProperty({
    description: 'Recipient email address',
    example: 'buyer@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Transaction identifier',
    example: 'txn_123456789',
  })
  @IsString()
  transactionId!: string;

  @ApiProperty({
    description: 'Legal or descriptive details of the transaction',
    example: 'Transferencia de propiedad del ítem #8484',
  })
  @IsString()
  details!: string;
}

/**
 * ActorUpgradedEmailDto
 */
export class ActorUpgradedEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'Previous actor type',
    example: 'collector',
  })
  @IsString()
  oldType!: string;

  @ApiProperty({
    description: 'New actor type',
    example: 'seller',
  })
  @IsString()
  newType!: string;
}

/**
 * TeamWelcomeEmailDto
 */
export class TeamWelcomeEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'Role in the team',
    example: 'developer',
  })
  @IsString()
  role!: string;
}

/**
 * CongratulationsEmailDto
 */
export class CongratulationsEmailDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'User name',
    example: 'John Doe',
  })
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'Achievement or reason for congratulations',
    example: 'Primera venta completada',
  })
  @IsString()
  achievement!: string;

  @ApiPropertyOptional({
    description: 'Personalized message',
    example: 'Gracias por tu esfuerzo, sigue así',
  })
  @IsOptional()
  @IsString()
  message?: string;
}

/**
 * BatchEmailItemDto
 */
export class BatchEmailItemDto {
  @ApiProperty({
    description: 'Recipient email address',
    example: 'user@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({
    description: 'Variables specific to this recipient',
    example: { name: 'John', code: 'ABC123' },
  })
  @IsOptional()
  variables?: Record<string, unknown>;
}

/**
 * BatchEmailDto
 */
export class BatchEmailDto {
  @ApiProperty({
    description: 'Array of recipient email addresses',
    example: ['user1@example.com', 'user2@example.com'],
    type: [String],
  })
  @IsArray()
  @IsEmail({}, { each: true })
  recipients!: string[];

  @ApiProperty({
    description: 'Email template to use',
    enum: EmailType,
    example: EmailType.WELCOME,
  })
  @IsEnum(EmailType)
  template!: EmailType;

  @ApiPropertyOptional({
    description: 'Common variables for all recipients',
    example: { companyName: 'Collexionis' },
  })
  @IsOptional()
  variables?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Email subject',
    example: 'Welcome to our platform',
  })
  @IsOptional()
  @IsString()
  subject?: string;
}
