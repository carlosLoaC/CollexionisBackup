"use strict";
/**
 * Email DTOs - With Swagger decorators for API documentation
 */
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
exports.BatchEmailDto = exports.BatchEmailItemDto = exports.CongratulationsEmailDto = exports.TeamWelcomeEmailDto = exports.ActorUpgradedEmailDto = exports.TransactionCompletedEmailDto = exports.PasswordResetEmailDto = exports.InvitationEmailDto = exports.WelcomeEmailDto = exports.SendVerificationCodeDto = exports.VerificationEmailDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const email_type_enum_1 = require("../enums/email-type.enum");
/**
 * SendEmailDto - Generic send email
 */
// Deprecated generic payload removed: we now expose dedicated DTOs per template
/**
 * VerificationEmailDto
 */
class VerificationEmailDto {
}
exports.VerificationEmailDto = VerificationEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], VerificationEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerificationEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Verification code for manual input',
        example: '735920',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerificationEmailDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Verification URL for one-click verification',
        example: 'https://collexionis.com/verify?token=abc123',
    }),
    (0, class_validator_1.IsUrl)(),
    __metadata("design:type", String)
], VerificationEmailDto.prototype, "verificationUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Expiration window (human readable)',
        example: '15 minutos',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerificationEmailDto.prototype, "expiresIn", void 0);
/**
 * SendVerificationCodeDto
 * DTO para el endpoint interno `/email/send-verification-code`
 */
class SendVerificationCodeDto {
}
exports.SendVerificationCodeDto = SendVerificationCodeDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'user@example.com' }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], SendVerificationCodeDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '123456' }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], SendVerificationCodeDto.prototype, "code", void 0);
/**
 * WelcomeEmailDto
 */
class WelcomeEmailDto {
}
exports.WelcomeEmailDto = WelcomeEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], WelcomeEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], WelcomeEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Actor type (collector, seller, etc.)',
        example: 'collector',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], WelcomeEmailDto.prototype, "actorType", void 0);
/**
 * InvitationEmailDto
 */
class InvitationEmailDto {
}
exports.InvitationEmailDto = InvitationEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Invited user email',
        example: 'newuser@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], InvitationEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Name of person who sent the invitation',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InvitationEmailDto.prototype, "invitedBy", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Actor/Organization name',
        example: 'Collexionis Team',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InvitationEmailDto.prototype, "actorName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Role assigned to the invited user',
        example: 'admin',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InvitationEmailDto.prototype, "role", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Invitation token',
        example: 'inv123xyz',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InvitationEmailDto.prototype, "token", void 0);
/**
 * PasswordResetEmailDto
 */
class PasswordResetEmailDto {
}
exports.PasswordResetEmailDto = PasswordResetEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], PasswordResetEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PasswordResetEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'One-time reset code the user can input manually',
        example: '482913',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PasswordResetEmailDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Reset URL the user can open directly',
        example: 'https://collexionis.com/reset?token=abc123',
    }),
    (0, class_validator_1.IsUrl)(),
    __metadata("design:type", String)
], PasswordResetEmailDto.prototype, "resetUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Expiration window (human readable)',
        example: '15 minutos',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PasswordResetEmailDto.prototype, "expiresIn", void 0);
/**
 * TransactionCompletedEmailDto
 */
class TransactionCompletedEmailDto {
}
exports.TransactionCompletedEmailDto = TransactionCompletedEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Recipient email address',
        example: 'buyer@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], TransactionCompletedEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Transaction identifier',
        example: 'txn_123456789',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], TransactionCompletedEmailDto.prototype, "transactionId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Legal or descriptive details of the transaction',
        example: 'Transferencia de propiedad del ítem #8484',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], TransactionCompletedEmailDto.prototype, "details", void 0);
/**
 * ActorUpgradedEmailDto
 */
class ActorUpgradedEmailDto {
}
exports.ActorUpgradedEmailDto = ActorUpgradedEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], ActorUpgradedEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ActorUpgradedEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Previous actor type',
        example: 'collector',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ActorUpgradedEmailDto.prototype, "oldType", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'New actor type',
        example: 'seller',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ActorUpgradedEmailDto.prototype, "newType", void 0);
/**
 * TeamWelcomeEmailDto
 */
class TeamWelcomeEmailDto {
}
exports.TeamWelcomeEmailDto = TeamWelcomeEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], TeamWelcomeEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], TeamWelcomeEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Role in the team',
        example: 'developer',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], TeamWelcomeEmailDto.prototype, "role", void 0);
/**
 * CongratulationsEmailDto
 */
class CongratulationsEmailDto {
}
exports.CongratulationsEmailDto = CongratulationsEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CongratulationsEmailDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'User name',
        example: 'John Doe',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CongratulationsEmailDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Achievement or reason for congratulations',
        example: 'Primera venta completada',
    }),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CongratulationsEmailDto.prototype, "achievement", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Personalized message',
        example: 'Gracias por tu esfuerzo, sigue así',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CongratulationsEmailDto.prototype, "message", void 0);
/**
 * BatchEmailItemDto
 */
class BatchEmailItemDto {
}
exports.BatchEmailItemDto = BatchEmailItemDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Recipient email address',
        example: 'user@example.com',
    }),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], BatchEmailItemDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Variables specific to this recipient',
        example: { name: 'John', code: 'ABC123' },
    }),
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Object)
], BatchEmailItemDto.prototype, "variables", void 0);
/**
 * BatchEmailDto
 */
class BatchEmailDto {
}
exports.BatchEmailDto = BatchEmailDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Array of recipient email addresses',
        example: ['user1@example.com', 'user2@example.com'],
        type: [String],
    }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsEmail)({}, { each: true }),
    __metadata("design:type", Array)
], BatchEmailDto.prototype, "recipients", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        description: 'Email template to use',
        enum: email_type_enum_1.EmailType,
        example: email_type_enum_1.EmailType.WELCOME,
    }),
    (0, class_validator_1.IsEnum)(email_type_enum_1.EmailType),
    __metadata("design:type", String)
], BatchEmailDto.prototype, "template", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Common variables for all recipients',
        example: { companyName: 'Collexionis' },
    }),
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Object)
], BatchEmailDto.prototype, "variables", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        description: 'Email subject',
        example: 'Welcome to our platform',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], BatchEmailDto.prototype, "subject", void 0);
