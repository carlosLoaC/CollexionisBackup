import {
  AuthOrganizationCreateResponseSchema,
  AuthOrganizationCreateUserResponseSchema,
  AuthOrganizationMembersResponseSchema,
  AuthOrganizationMembershipResponseSchema,
  AuthSimpleMessageResponseSchema,
  AuthVerifyEmailResponseSchema,
} from '@collexionis/lib';
import {
  CreateOrganizationAuthDto,
  CreateOrganizationUserDto,
  SecureVerifyEmailDto,
  SendEmailVerificationDto,
  UpdateMembershipRoleDto,
  UpdateMembershipStatusDto,
  VerifyEmailWithCodeDto,
} from '@collexionis/lib/dtos';
import { Body, Controller, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { enforceContract } from '../contracts/auth-contract.enforcer';
import { OrganizationService } from './organization.service';

@ApiTags('Organization Auth')
@Controller('organization/auth')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Post()
  @ApiOperation({ summary: 'Crear organizacion (solo system collaborators)' })
  async createOrganization(@Headers('authorization') authorization: string, @Body() dto: CreateOrganizationAuthDto) {
    const response = await this.organizationService.createOrganization(authorization, dto);
    return enforceContract(AuthOrganizationCreateResponseSchema, response, 'auth.organization.create.response');
  }

  @Post('user')
  @ApiOperation({ summary: 'Crear usuario y membership dentro de una organizacion' })
  async createOrgUser(@Headers('authorization') authorization: string, @Body() dto: CreateOrganizationUserDto) {
    const response = await this.organizationService.createOrganizationUser(authorization, dto);
    return enforceContract(AuthOrganizationCreateUserResponseSchema, response, 'auth.organization.create-user.response');
  }

  @Post('email/resend')
  @ApiOperation({ summary: 'Reenviar codigo de verificacion de email' })
  async resendVerificationEmail(@Body() dto: SendEmailVerificationDto) {
    const response = await this.organizationService.sendVerification(dto.email);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.organization.resend-verification.response');
  }

  @Post('email/verify')
  @ApiOperation({ summary: 'Verificar email con codigo' })
  async verifyEmail(@Body() dto: VerifyEmailWithCodeDto) {
    const response = await this.organizationService.verifyEmailWithCode(dto);
    return enforceContract(AuthVerifyEmailResponseSchema, response, 'auth.organization.verify-email.response');
  }

  @Post('email/verify-secure')
  @ApiOperation({ summary: 'Verificar email con codigo (secure)' })
  async verifyEmailSecure(@Body() dto: SecureVerifyEmailDto) {
    const response = await this.organizationService.verifyEmailWithCode({ email: dto.email, code: dto.code });
    return enforceContract(AuthVerifyEmailResponseSchema, response, 'auth.organization.verify-email-secure.response');
  }

  @Patch('membership/:id/role')
  @ApiOperation({ summary: 'Actualizar rol de un membership' })
  @ApiParam({ name: 'id', description: 'Membership UUID' })
  async updateMembershipRole(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() dto: UpdateMembershipRoleDto,
  ) {
    const response = await this.organizationService.updateMembershipRole(authorization, id, dto);
    return enforceContract(AuthOrganizationMembershipResponseSchema, response, 'auth.organization.update-membership-role.response');
  }

  @Patch('membership/:id/status')
  @ApiOperation({ summary: 'Actualizar estado de un membership' })
  @ApiParam({ name: 'id', description: 'Membership UUID' })
  async updateMembershipStatus(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() dto: UpdateMembershipStatusDto,
  ) {
    const response = await this.organizationService.updateMembershipStatus(authorization, id, dto);
    return enforceContract(AuthOrganizationMembershipResponseSchema, response, 'auth.organization.update-membership-status.response');
  }

  @Get(':organizationId/members')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar miembros de una organizacion por actor' })
  @ApiParam({ name: 'organizationId', description: 'Organization UUID' })
  async getMembers(
    @Headers('authorization') authorization: string,
    @Param('organizationId') organizationId: string,
  ) {
    const response = await this.organizationService.getMembers(authorization, organizationId);
    return enforceContract(AuthOrganizationMembersResponseSchema, response, 'auth.organization.members.response');
  }
}
