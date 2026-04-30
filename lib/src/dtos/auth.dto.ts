// Import all dependencies first
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsDateString,
    IsEmail,
    IsEnum,
    IsIn,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Length,
    Matches,
    Min,
    MinLength
} from 'class-validator';
import { ActorMembershipRole, ActorMembershipStatus, OrganizationType } from '../enums/actor.enums';
// Allow Prisma $Enums types for enum fields
// @ts-ignore
import type { $Enums as PrismaEnums } from '@collexionis/lib/prisma-client';

export class CreateOrganizationAuthDto {
  @ApiProperty({ description: 'Legal name of the organization' })
  @IsString()
  @Length(1, 200)
  legalName: string;

  @ApiProperty({ description: 'Public display name' })
  @IsString()
  @Length(1, 200)
  publicName: string;

  @ApiProperty({ description: 'Organization type', enum: OrganizationType })
  @IsEnum(OrganizationType)
  organizationType: OrganizationType;

  @ApiPropertyOptional({ description: 'Country code (ISO 3166-1 alpha-2)' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Website URL' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ description: 'Logo URL' })
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional({ description: 'Organization description' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @ApiPropertyOptional({ description: 'Banner URL' })
  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @ApiPropertyOptional({ description: 'Optional owner actor id to link membership' })
  @IsOptional()
  @IsUUID()
  ownerActorId?: string;
}

// --- Organization DTOs ---

export class AddReputationDto {
  @ApiProperty({ description: 'Organization or user ID' })
  @IsUUID()
  id: string;

  @ApiProperty({ description: 'Reputation delta (positive or negative)' })
  @IsInt()
  delta: number;

  @ApiProperty({ description: 'Source of reputation change' })
  @IsString()
  source: string;

  @ApiPropertyOptional({ description: 'Reason for reputation change' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateMembershipDto {
  @ApiProperty({ description: 'Actor ID' })
  @IsUUID()
  actorId: string;

  @ApiProperty({ description: 'Organization Actor ID' })
  @IsUUID()
  organizationActorId: string;

  @ApiProperty({ description: 'Profile/User ID' })
  @IsUUID()
  profileId: string;

  @ApiProperty({ description: 'Role', enum: ActorMembershipRole })
  @IsEnum(ActorMembershipRole)
  role: PrismaEnums.ActorMembershipRole;
}


export class UpdateMembershipDto {
  @ApiProperty({ description: 'Role', enum: ActorMembershipRole, required: false })
  @IsOptional()
  @IsEnum(ActorMembershipRole)
  role?: PrismaEnums.ActorMembershipRole;

  @ApiProperty({ description: 'Status', enum: ActorMembershipStatus, required: false })
  @IsOptional()
  @IsEnum(ActorMembershipStatus)
  status?: PrismaEnums.ActorMembershipStatus;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional({ description: 'Legal name' })
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional({ description: 'Public name' })
  @IsOptional()
  @IsString()
  publicName?: string;

  @ApiPropertyOptional({ description: 'Organization type', enum: OrganizationType })
  @IsOptional()
  @IsEnum(OrganizationType)
  organizationType?: PrismaEnums.OrganizationType;

  @ApiPropertyOptional({ description: 'Country code (ISO 3166-1 alpha-2)' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Website URL' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ description: 'Logo URL' })
  @IsOptional()
  @IsString()
  logoUrl?: string;
}

// --- Profile DTOs ---

export class AddXpDto {
  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  xp: number;

  @ApiProperty({ example: 'Participación en evento', required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateProfileDto {
  @ApiProperty({ example: 'auth-user-uuid' })
  @IsUUID()
  authUserId: string;

  @ApiProperty({ example: 'johndoe', required: false })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ example: 'John Doe', required: false })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiProperty({ example: 'https://avatar.url', required: false })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiProperty({ example: 'Coleccionista competitivo', required: false })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiProperty({ example: 'AR', required: false, description: 'ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiProperty({ example: 'Buenos Aires', required: false })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  city?: string;

  @ApiProperty({ example: 'AR', required: false, description: 'Geo fallback ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  geoCountryCode?: string;

  @ApiProperty({ example: 'Buenos Aires', required: false, description: 'Geo fallback city inferred from last location' })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  geoCity?: string;

  @ApiProperty({ example: 'es-AR', required: false })
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiProperty({ example: 'America/Argentina/Buenos_Aires', required: false })
  @IsOptional()
  @IsString()
  timezone?: string;
}

export class UpdateProfileDto {
  @ApiProperty({ example: 'johndoe', required: false })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ example: 'John Doe', required: false })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiProperty({ example: 'https://avatar.url', required: false })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiProperty({ example: 'Coleccionista competitivo', required: false })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiProperty({ example: 'AR', required: false, description: 'ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiProperty({ example: 'Buenos Aires', required: false })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  city?: string;

  @ApiProperty({ example: 'AR', required: false, description: 'Geo fallback ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  geoCountryCode?: string;

  @ApiProperty({ example: 'Buenos Aires', required: false, description: 'Geo fallback city inferred from last location' })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  geoCity?: string;

  @ApiProperty({ example: 'es-AR', required: false })
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiProperty({ example: 'America/Argentina/Buenos_Aires', required: false })
  @IsOptional()
  @IsString()
  timezone?: string;
}

export class CreateUserSettingsDto {
  @ApiProperty({ example: 'profile-uuid' })
  @IsUUID()
  profileId: string;

  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false })
  @IsOptional()
  @IsEnum(['LIGHT', 'DARK', 'SYSTEM'])
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @ApiProperty({ example: 'USD', required: false, description: 'Preferred ISO 4217 currency code' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  preferredCurrency?: string;

  @ApiProperty({ example: 'approximate', required: false, enum: ['off', 'approximate', 'exact'] })
  @IsOptional()
  @IsString()
  @IsIn(['off', 'approximate', 'exact'])
  locationPrecision?: 'off' | 'approximate' | 'exact';

  @ApiProperty({ example: -34.603722, required: false })
  @IsOptional()
  @IsNumber()
  lastLatitude?: number;

  @ApiProperty({ example: -58.381592, required: false })
  @IsOptional()
  @IsNumber()
  lastLongitude?: number;

  @ApiProperty({ example: 52.45, required: false })
  @IsOptional()
  @IsNumber()
  lastLocationAccuracy?: number;

  @ApiProperty({ example: '2026-03-07T12:34:56.000Z', required: false })
  @IsOptional()
  @IsDateString()
  lastLocationUpdatedAt?: string;
}

export class UpdateUserSettingsDto {
  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false })
  @IsOptional()
  @IsEnum(['LIGHT', 'DARK', 'SYSTEM'])
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @ApiProperty({ example: 'USD', required: false, description: 'Preferred ISO 4217 currency code' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  preferredCurrency?: string;

  @ApiProperty({ example: 'approximate', required: false, enum: ['off', 'approximate', 'exact'] })
  @IsOptional()
  @IsString()
  @IsIn(['off', 'approximate', 'exact'])
  locationPrecision?: 'off' | 'approximate' | 'exact';

  @ApiProperty({ example: -34.603722, required: false })
  @IsOptional()
  @IsNumber()
  lastLatitude?: number;

  @ApiProperty({ example: -58.381592, required: false })
  @IsOptional()
  @IsNumber()
  lastLongitude?: number;

  @ApiProperty({ example: 52.45, required: false })
  @IsOptional()
  @IsNumber()
  lastLocationAccuracy?: number;

  @ApiProperty({ example: '2026-03-07T12:34:56.000Z', required: false })
  @IsOptional()
  @IsDateString()
  lastLocationUpdatedAt?: string;
}

export class CreateOrganizationSettingsDto {
  @ApiProperty({ example: 'org-uuid' })
  @IsUUID()
  organizationId: string;

  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false })
  @IsOptional()
  @IsEnum(['LIGHT', 'DARK', 'SYSTEM'])
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @ApiProperty({ example: 'USD', required: false, description: 'Preferred ISO 4217 currency code' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  preferredCurrency?: string;
}

export class UpdateOrganizationSettingsDto {
  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false })
  @IsOptional()
  @IsEnum(['LIGHT', 'DARK', 'SYSTEM'])
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @ApiProperty({ example: 'USD', required: false, description: 'Preferred ISO 4217 currency code' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  preferredCurrency?: string;
}

export class SignInDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token issued by Supabase' })
  @IsString()
  refreshToken: string;
}

export class SignOutDto {
  @ApiProperty({ description: 'Supabase auth user id (UUID)' })
  @IsUUID()
  userId: string;
}

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
const STRONG_PASSWORD_MSG =
  'Password must be at least 8 characters and include uppercase, lowercase, number, and special character';

export class IndividualSignUpDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8, description: 'Min 8 chars, must include uppercase, lowercase, digit, and special character' })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  password: string;

  @ApiPropertyOptional({ description: 'Username to associate as metadata' })
  @IsOptional()
  @IsString()
  @Length(3, 30)
  username?: string;

  @ApiPropertyOptional({ description: 'Display name to associate as metadata' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @ApiPropertyOptional({ description: 'Full name (alias para displayName)' })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Persona del individuo (collector/seller)' })
  @IsOptional()
  @IsString()
  persona?: string;

  @ApiPropertyOptional({ description: 'Confirmación explícita de aceptación de términos en UI' })
  @IsOptional()
  @IsBoolean()
  acceptedTerms?: boolean;

  @ApiPropertyOptional({ description: 'Alias legacy de acceptedTerms para compatibilidad de clientes antiguos' })
  @IsOptional()
  @IsBoolean()
  termsAccepted?: boolean;

  // ---------- Pioneer / pre-launch lead capture (Coming Soon form) ----------

  @ApiPropertyOptional({ description: 'Marca el registro como pionero del closed beta' })
  @IsOptional()
  @IsBoolean()
  betaFounder?: boolean;

  @ApiPropertyOptional({ description: 'Origen del lead (e.g. pioneer-coming-soon)' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  leadSource?: string;

  @ApiPropertyOptional({ description: 'Alias legacy de leadSource' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  source?: string;

  @ApiPropertyOptional({ description: 'Locale detectado en el cliente al registrar (e.g. es-CO)' })
  @IsOptional()
  @IsString()
  @Length(2, 10)
  leadLocale?: string;

  @ApiPropertyOptional({ description: 'Alias legacy de leadLocale' })
  @IsOptional()
  @IsString()
  @Length(2, 10)
  locale?: string;

  @ApiPropertyOptional({ description: 'Teléfono WhatsApp en formato E.164 (+##########)' })
  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{6,14}$/, { message: 'whatsappPhone must be in E.164 format' })
  whatsappPhone?: string;

  @ApiPropertyOptional({ description: 'Consentimiento explícito para invitación al grupo de WhatsApp' })
  @IsOptional()
  @IsBoolean()
  whatsappConsent?: boolean;

  @ApiPropertyOptional({ description: 'Alias legacy de whatsappConsent' })
  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;
}

export class OrganizationSignUpDto {
  @ApiProperty({ example: 'org-admin@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8, description: 'Min 8 chars, must include uppercase, lowercase, digit, and special character' })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  password: string;

  @ApiPropertyOptional({ description: 'Public organization name' })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  publicName?: string;

  @ApiPropertyOptional({ description: 'Legal name' })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  legalName?: string;
}

export class AdminSignUpDto {
  @ApiProperty({ example: 'admin@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 10, description: 'Min 10 chars admin password with complexity requirement' })
  @IsString()
  @MinLength(10)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  password: string;

  @ApiPropertyOptional({ description: 'Display name for the admin account' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;
}

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;
}

export class VerifyPasswordResetCodeDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456', description: '6-digit password reset code' })
  @IsString()
  @Length(6, 6)
  code: string;
}

export class ResetPasswordWithCodeDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456', description: '6-digit password reset code' })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiProperty({ minLength: 8, description: 'New password - min 8 chars with complexity requirement' })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  newPassword: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Supabase auth user id (UUID)' })
  @IsUUID()
  userId: string;

  @ApiProperty({ minLength: 8, description: 'New password - min 8 chars with complexity requirement' })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  newPassword: string;
}

export class SendEmailVerificationDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;
}


export class CreateOrganizationUserDto {
  @ApiProperty({ description: 'Organization id (UUID)' })
  @IsUUID()
  organizationId: string;

  @ApiProperty({ example: 'member@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8, description: 'Min 8 chars with complexity requirement' })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  password: string;

  @ApiProperty({ description: 'Role within the organization', enum: ActorMembershipRole })
  @IsEnum(ActorMembershipRole)
  role: ActorMembershipRole;

  @ApiPropertyOptional({ description: 'Profile id to link (if already exists)' })
  @IsOptional()
  @IsUUID()
  profileId?: string;

  @ApiPropertyOptional({ description: 'Display name metadata' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;
}

export class UpdateMembershipRoleDto {
  @ApiProperty({ description: 'New role', enum: ActorMembershipRole })
  @IsEnum(ActorMembershipRole)
  role: ActorMembershipRole;
}

export class UpdateMembershipStatusDto {
  @ApiProperty({ description: 'New status', enum: ActorMembershipStatus })
  @IsEnum(ActorMembershipStatus)
  status: ActorMembershipStatus;
}
export class UpdateOrganizationProfileDto {
  @ApiPropertyOptional({ description: 'Display name' })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional({ description: 'Avatar URL' })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional({ description: 'Banner URL' })
  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateAchievementDto {
  @ApiProperty({ description: 'Achievement code (unique identifier)' })
  @IsString()
  @Length(1, 100)
  code: string;

  @ApiProperty({ description: 'Achievement name' })
  @IsString()
  @Length(1, 100)
  name: string;

  @ApiPropertyOptional({ description: 'Achievement description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Achievement icon URL' })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional({ description: 'XP reward for unlocking' })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpReward?: number;

  @ApiPropertyOptional({ description: 'Achievement rarity' })
  @IsOptional()
  @IsString()
  rarity?: string;
}

export class UnlockAchievementDto {
  @ApiProperty({ description: 'Profile ID' })
  @IsUUID()
  profileId: string;

  @ApiProperty({ description: 'Achievement code (unique identifier)' })
  @IsString()
  code: string;
}
/**
 * Login Request DTO
 */
export interface LoginRequestDto {
  email: string;
  password: string;
}

/**
 * Login Response DTO
 */
export interface LoginResponseDto {
  access_token: string;
  refresh_token?: string;
  user: {
    id: string;
    email: string;
    name?: string;
  };
}

/**
 * Register Request DTO
 */
export interface RegisterRequestDto {
  email: string;
  password: string;
  name?: string;
  confirmPassword: string;
}

/**
 * Email verification with code (manual verification flow)
 * Seguro y soportado por industria (Google, Microsoft, GitHub):
 * - Token TTL: 10 minutos
 * - Tied a email específico
 * - Rate limiting en intentos
 * - Auto-login con session token válido
 */
export class VerifyEmailWithCodeDto {
  @ApiProperty({ description: 'Email address to verify' })
  @IsEmail()
  email: string;

  @ApiProperty({ description: '6-digit verification code (sent via email)' })
  @IsString()
  @Length(6, 6)
  code: string;
}

/**
 * Response after email verification
 * Retorna sesión completa para auto-login
 */
export interface VerificationResponseDto {
  success: boolean;
  message: string;
  session: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: string;
    user: {
      id: string;
      email: string;
      email_confirmed_at: string;
      user_metadata: {
        role?: string;
        displayName?: string;
        username?: string;
      };
    };
  };
  personal: {
    actorId: string;
    actorType: 'INDIVIDUAL' | 'ORGANIZATION';
    role: 'COLLECTOR' | 'SELLER' | 'COMMERCE' | 'COMPANY' | 'SYSTEM'; // ✅ Para redireccionamiento
    profileId: string | null;
    organizationId: string | null;
    status: string;
    profile: any;
    organization: any;
  };
  actorMemberships?: any[]; // ✅ Para trazabilidad si es miembro de empresa
}

/**
 * Validación segura para registro
 */
export class SecureRegisterDto {
  @ApiProperty({ description: 'Email válido del usuario' })
  @IsEmail({}, { message: 'Formato de email inválido' })
  email: string;

  @ApiProperty({ description: 'Nombre completo (2-100 caracteres)' })
  @IsString()
  @MinLength(2, { message: 'Nombre debe tener al menos 2 caracteres' })
  @Length(2, 100, { message: 'Nombre no debe exceder 100 caracteres' })
  fullName: string;

  @ApiProperty({ description: 'Contraseña con requisitos de seguridad' })
  @IsString()
  @MinLength(8, { message: 'Contraseña debe tener al menos 8 caracteres' })
  @Length(8, 128, { message: 'Contraseña no debe exceder 128 caracteres' })
  password: string;
}

/**
 * Validación segura para verificación de email
 */
export class SecureVerifyEmailDto {
  @ApiProperty({ description: 'Email a verificar' })
  @IsEmail({}, { message: 'Formato de email inválido' })
  email: string;

  @ApiProperty({ description: 'Código de verificación de 6 dígitos' })
  @IsString()
  @Length(6, 6, { message: 'Código debe ser exactamente 6 dígitos' })
  code: string;
}

/**
 * Validación segura para cambio de contraseña
 */
export class SecureChangePasswordDto {
  @ApiProperty({ description: 'Contraseña actual' })
  @IsString()
  @MinLength(8, { message: 'Contraseña debe tener al menos 8 caracteres' })
  oldPassword: string;

  @ApiProperty({ description: 'Nueva contraseña' })
  @IsString()
  @MinLength(8, { message: 'Contraseña debe tener al menos 8 caracteres' })
  @Length(8, 128, { message: 'Contraseña no debe exceder 128 caracteres' })
  newPassword: string;
}

// ============================================
// GDPR Compliance DTOs
// ============================================

/**
 * Request data export (GDPR Art. 15 - Right to access)
 */
export class RequestDataExportDto {
  @ApiPropertyOptional({ description: 'Email address for export delivery (optional, uses authenticated user if not provided)' })
  @IsOptional()
  @IsEmail()
  exportEmail?: string;

  @ApiPropertyOptional({ description: 'Include full audit trail' })
  @IsOptional()
  @IsBoolean()
  includeAudit?: boolean;

  @ApiPropertyOptional({ description: 'Include consent records' })
  @IsOptional()
  @IsBoolean()
  includeConsents?: boolean;
}

/**
 * Request account deletion (GDPR Art. 17 - Right to be forgotten)
 */
export class RequestDeletionDto {
  @ApiPropertyOptional({ description: 'Reason for deletion' })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;

  @ApiPropertyOptional({ description: 'Confirmation code (if requiring 2-factor deletion confirmation)' })
  @IsOptional()
  @IsString()
  confirmationCode?: string;
}

/**
 * Cancel pending deletion request (within grace period)
 */
export class CancelDeletionDto {
  @ApiProperty({ description: 'Cancellation verification code sent to email' })
  @IsString()
  verificationCode: string;

  @ApiPropertyOptional({ description: 'Reason for cancellation' })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;
}

/**
 * Update consent record
 */
export class UpdateConsentDto {
  @ApiProperty({ description: 'Consent type', enum: ['TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'] })
  @IsEnum(['TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'])
  consentType: 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';

  @ApiProperty({ description: 'Consent given (true) or revoked (false)' })
  @IsBoolean()
  given: boolean;

  @ApiPropertyOptional({ description: 'Policy version being consented to (optional)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}

/**
 * Consent status response
 */
export class ConsentStatusDto {
  id: string;
  authUserId: string;
  consentType: 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';
  version: number;
  given: boolean;
  givenAt?: string;
  revokedAt?: string;
}

/**
 * Deletion request status response
 */
export class DeletionRequestStatusDto {
  id: string;
  status: 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  requestedAt: string;
  gracePeriodEnd: string;
  deletedAt?: string;
  daysRemaining: number;
  canCancel: boolean;
}

/**
 * Data export status response
 */
export class DataExportStatusDto {
  id: string;
  status: 'SUBMITTED' | 'IN_PROGRESS' | 'READY' | 'EXPIRED' | 'FAILED';
  requestedAt: string;
  completedAt?: string;
  expiresAt: string;
  downloadUrl?: string;
  sizeBytes?: number;
}
