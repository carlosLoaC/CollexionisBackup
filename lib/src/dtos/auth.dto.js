"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecureChangePasswordDto = exports.SecureVerifyEmailDto = exports.SecureRegisterDto = exports.VerifyEmailWithCodeDto = exports.UnlockAchievementDto = exports.CreateAchievementDto = exports.UpdateOrganizationProfileDto = exports.UpdateMembershipStatusDto = exports.UpdateMembershipRoleDto = exports.CreateOrganizationUserDto = exports.SendEmailVerificationDto = exports.ResetPasswordDto = exports.RequestPasswordResetDto = exports.AdminSignUpDto = exports.OrganizationSignUpDto = exports.IndividualSignUpDto = exports.SignOutDto = exports.RefreshTokenDto = exports.SignInDto = exports.UpdateUserSettingsDto = exports.CreateUserSettingsDto = exports.UpdateProfileDto = exports.CreateProfileDto = exports.AddXpDto = exports.UpdateOrganizationDto = exports.UpdateMembershipDto = exports.CreateMembershipDto = exports.AddReputationDto = exports.CreateOrganizationAuthDto = void 0;
// Import all dependencies first
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const actor_enums_1 = require("../enums/actor.enums");
class CreateOrganizationAuthDto {
}
exports.CreateOrganizationAuthDto = CreateOrganizationAuthDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Legal name of the organization' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "legalName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Public display name' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "publicName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Organization type', enum: actor_enums_1.OrganizationType }),
    (0, class_validator_1.IsEnum)(actor_enums_1.OrganizationType),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "organizationType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Country code (ISO 3166-1 alpha-2)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "countryCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Website URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "website", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Logo URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "logoUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Organization description' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(0, 1000),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Banner URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "bannerUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Optional owner actor id to link membership' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateOrganizationAuthDto.prototype, "ownerActorId", void 0);
// --- Organization DTOs ---
class AddReputationDto {
}
exports.AddReputationDto = AddReputationDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Organization or user ID' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AddReputationDto.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Reputation delta (positive or negative)' }),
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], AddReputationDto.prototype, "delta", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Source of reputation change' }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AddReputationDto.prototype, "source", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Reason for reputation change' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AddReputationDto.prototype, "reason", void 0);
class CreateMembershipDto {
}
exports.CreateMembershipDto = CreateMembershipDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Actor ID' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateMembershipDto.prototype, "actorId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Organization Actor ID' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateMembershipDto.prototype, "organizationActorId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Profile/User ID' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateMembershipDto.prototype, "profileId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Role', enum: actor_enums_1.ActorMembershipRole }),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipRole),
    __metadata("design:type", String)
], CreateMembershipDto.prototype, "role", void 0);
class UpdateMembershipDto {
}
exports.UpdateMembershipDto = UpdateMembershipDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Role', enum: actor_enums_1.ActorMembershipRole, required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipRole),
    __metadata("design:type", String)
], UpdateMembershipDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Status', enum: actor_enums_1.ActorMembershipStatus, required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipStatus),
    __metadata("design:type", String)
], UpdateMembershipDto.prototype, "status", void 0);
class UpdateOrganizationDto {
}
exports.UpdateOrganizationDto = UpdateOrganizationDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Legal name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "legalName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Public name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "publicName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Organization type', enum: actor_enums_1.OrganizationType }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(actor_enums_1.OrganizationType),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "organizationType", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Country code (ISO 3166-1 alpha-2)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "countryCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Website URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "website", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Logo URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationDto.prototype, "logoUrl", void 0);
// --- Profile DTOs ---
class AddXpDto {
}
exports.AddXpDto = AddXpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 100 }),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], AddXpDto.prototype, "xp", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'Participación en evento', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AddXpDto.prototype, "reason", void 0);
class CreateProfileDto {
}
exports.CreateProfileDto = CreateProfileDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'auth-user-uuid' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "authUserId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'johndoe', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'John Doe', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'https://avatar.url', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "avatarUrl", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'Coleccionista competitivo', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "bio", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'AR', required: false, description: 'ISO 3166-1 alpha-2' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "countryCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'es-AR', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'America/Argentina/Buenos_Aires', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProfileDto.prototype, "timezone", void 0);
class UpdateProfileDto {
}
exports.UpdateProfileDto = UpdateProfileDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'johndoe', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'John Doe', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'https://avatar.url', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "avatarUrl", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'Coleccionista competitivo', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "bio", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'AR', required: false, description: 'ISO 3166-1 alpha-2' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "countryCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'es-AR', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'America/Argentina/Buenos_Aires', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateProfileDto.prototype, "timezone", void 0);
class CreateUserSettingsDto {
}
exports.CreateUserSettingsDto = CreateUserSettingsDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'profile-uuid' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateUserSettingsDto.prototype, "profileId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'en', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateUserSettingsDto.prototype, "language", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(['LIGHT', 'DARK', 'SYSTEM']),
    __metadata("design:type", String)
], CreateUserSettingsDto.prototype, "theme", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true, required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateUserSettingsDto.prototype, "notificationsEnabled", void 0);
class UpdateUserSettingsDto {
}
exports.UpdateUserSettingsDto = UpdateUserSettingsDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'en', required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateUserSettingsDto.prototype, "language", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'DARK', enum: ['LIGHT', 'DARK', 'SYSTEM'], required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(['LIGHT', 'DARK', 'SYSTEM']),
    __metadata("design:type", String)
], UpdateUserSettingsDto.prototype, "theme", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: true, required: false }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateUserSettingsDto.prototype, "notificationsEnabled", void 0);
class SignInDto {
}
exports.SignInDto = SignInDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'user@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], SignInDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 6 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], SignInDto.prototype, "password", void 0);
class RefreshTokenDto {
}
exports.RefreshTokenDto = RefreshTokenDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Refresh token issued by Supabase' }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RefreshTokenDto.prototype, "refreshToken", void 0);
class SignOutDto {
}
exports.SignOutDto = SignOutDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Supabase auth user id (UUID)' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], SignOutDto.prototype, "userId", void 0);
class IndividualSignUpDto {
}
exports.IndividualSignUpDto = IndividualSignUpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'user@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 6 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Username to associate as metadata' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 30),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "username", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Display name to associate as metadata' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Full name (alias para displayName)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "fullName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Persona del individuo (collector/seller)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], IndividualSignUpDto.prototype, "persona", void 0);
class OrganizationSignUpDto {
}
exports.OrganizationSignUpDto = OrganizationSignUpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'org-admin@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], OrganizationSignUpDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 6 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], OrganizationSignUpDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Public organization name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], OrganizationSignUpDto.prototype, "publicName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Legal name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], OrganizationSignUpDto.prototype, "legalName", void 0);
class AdminSignUpDto {
}
exports.AdminSignUpDto = AdminSignUpDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'admin@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], AdminSignUpDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 10, description: 'Strong admin password' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(10),
    __metadata("design:type", String)
], AdminSignUpDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Display name for the admin account' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], AdminSignUpDto.prototype, "displayName", void 0);
class RequestPasswordResetDto {
}
exports.RequestPasswordResetDto = RequestPasswordResetDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'user@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], RequestPasswordResetDto.prototype, "email", void 0);
class ResetPasswordDto {
}
exports.ResetPasswordDto = ResetPasswordDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Supabase auth user id (UUID)' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ResetPasswordDto.prototype, "userId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 6 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], ResetPasswordDto.prototype, "newPassword", void 0);
class SendEmailVerificationDto {
}
exports.SendEmailVerificationDto = SendEmailVerificationDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'user@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], SendEmailVerificationDto.prototype, "email", void 0);
class CreateOrganizationUserDto {
}
exports.CreateOrganizationUserDto = CreateOrganizationUserDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Organization id (UUID)' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "organizationId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'member@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ minLength: 6 }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "password", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Role within the organization', enum: actor_enums_1.ActorMembershipRole }),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipRole),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Profile id to link (if already exists)' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "profileId", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Display name metadata' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], CreateOrganizationUserDto.prototype, "displayName", void 0);
class UpdateMembershipRoleDto {
}
exports.UpdateMembershipRoleDto = UpdateMembershipRoleDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'New role', enum: actor_enums_1.ActorMembershipRole }),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipRole),
    __metadata("design:type", String)
], UpdateMembershipRoleDto.prototype, "role", void 0);
class UpdateMembershipStatusDto {
}
exports.UpdateMembershipStatusDto = UpdateMembershipStatusDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'New status', enum: actor_enums_1.ActorMembershipStatus }),
    (0, class_validator_1.IsEnum)(actor_enums_1.ActorMembershipStatus),
    __metadata("design:type", String)
], UpdateMembershipStatusDto.prototype, "status", void 0);
class UpdateOrganizationProfileDto {
}
exports.UpdateOrganizationProfileDto = UpdateOrganizationProfileDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Display name' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationProfileDto.prototype, "displayName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Avatar URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationProfileDto.prototype, "avatarUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Banner URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationProfileDto.prototype, "bannerUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Description' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateOrganizationProfileDto.prototype, "description", void 0);
class CreateAchievementDto {
}
exports.CreateAchievementDto = CreateAchievementDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Achievement code (unique identifier)' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], CreateAchievementDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Achievement name' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], CreateAchievementDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Achievement description' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateAchievementDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Achievement icon URL' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateAchievementDto.prototype, "iconUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'XP reward for unlocking' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateAchievementDto.prototype, "xpReward", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Achievement rarity' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateAchievementDto.prototype, "rarity", void 0);
class UnlockAchievementDto {
}
exports.UnlockAchievementDto = UnlockAchievementDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Profile ID' }),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], UnlockAchievementDto.prototype, "profileId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Achievement code (unique identifier)' }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UnlockAchievementDto.prototype, "code", void 0);
/**
 * Email verification with code (manual verification flow)
 * Seguro y soportado por industria (Google, Microsoft, GitHub):
 * - Token TTL: 10 minutos
 * - Tied a email específico
 * - Rate limiting en intentos
 * - Auto-login con session token válido
 */
class VerifyEmailWithCodeDto {
}
exports.VerifyEmailWithCodeDto = VerifyEmailWithCodeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Email address to verify' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], VerifyEmailWithCodeDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: '6-digit verification code (sent via email)' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(6, 6),
    __metadata("design:type", String)
], VerifyEmailWithCodeDto.prototype, "code", void 0);
/**
 * Validación segura para registro
 */
class SecureRegisterDto {
}
exports.SecureRegisterDto = SecureRegisterDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Email válido del usuario' }),
    (0, class_validator_1.IsEmail)({}, { message: 'Formato de email inválido' }),
    __metadata("design:type", String)
], SecureRegisterDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Nombre completo (2-100 caracteres)' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2, { message: 'Nombre debe tener al menos 2 caracteres' }),
    (0, class_validator_1.Length)(2, 100, { message: 'Nombre no debe exceder 100 caracteres' }),
    __metadata("design:type", String)
], SecureRegisterDto.prototype, "fullName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Contraseña con requisitos de seguridad' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8, { message: 'Contraseña debe tener al menos 8 caracteres' }),
    (0, class_validator_1.Length)(8, 128, { message: 'Contraseña no debe exceder 128 caracteres' }),
    __metadata("design:type", String)
], SecureRegisterDto.prototype, "password", void 0);
/**
 * Validación segura para verificación de email
 */
class SecureVerifyEmailDto {
}
exports.SecureVerifyEmailDto = SecureVerifyEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Email a verificar' }),
    (0, class_validator_1.IsEmail)({}, { message: 'Formato de email inválido' }),
    __metadata("design:type", String)
], SecureVerifyEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Código de verificación de 6 dígitos' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(6, 6, { message: 'Código debe ser exactamente 6 dígitos' }),
    __metadata("design:type", String)
], SecureVerifyEmailDto.prototype, "code", void 0);
/**
 * Validación segura para cambio de contraseña
 */
class SecureChangePasswordDto {
}
exports.SecureChangePasswordDto = SecureChangePasswordDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Contraseña actual' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8, { message: 'Contraseña debe tener al menos 8 caracteres' }),
    __metadata("design:type", String)
], SecureChangePasswordDto.prototype, "oldPassword", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Nueva contraseña' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8, { message: 'Contraseña debe tener al menos 8 caracteres' }),
    (0, class_validator_1.Length)(8, 128, { message: 'Contraseña no debe exceder 128 caracteres' }),
    __metadata("design:type", String)
], SecureChangePasswordDto.prototype, "newPassword", void 0);
