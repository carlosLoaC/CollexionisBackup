import {
    IndividualSignUpDto,
    RefreshTokenDto,
    RequestPasswordResetDto,
    ResetPasswordDto,
    ResetPasswordWithCodeDto,
    SecureVerifyEmailDto,
    SendEmailVerificationDto,
    SignInDto,
    VerifyPasswordResetCodeDto,
    RequestDataExportDto,
    RequestDeletionDto,
    CancelDeletionDto,
    UpdateConsentDto,
} from '@collexionis/lib/dtos';
import {
  AuthAdminAuditLogsResponseSchema,
  AuthAdminBreachMarkReportedResponseSchema,
  AuthAdminBreachPendingResponseSchema,
  AuthAdminBreachReportResponseSchema,
  AuthAdminComplianceOverviewResponseSchema,
  AuthAdminConsentStatsResponseSchema,
  AuthAdminDeletionRequestsResponseSchema,
  AuthAdminFraudAlertsResponseSchema,
  AuthAdminLoginAttemptsResponseSchema,
  AuthAdminLoginStatsResponseSchema,
  AuthAdminUserConsentsResponseSchema,
  AuthConsentUpdateResponseSchema,
  AuthConsentsResponseSchema,
  AuthContextResponseSchema,
  AuthCurrentUserResponseSchema,
  AuthDataExportResponseSchema,
  AuthDataExportStatusResponseSchema,
  AuthDeleteAccountResponseSchema,
  AuthDeletionRequestResponseSchema,
  AuthDeletionStatusResponseSchema,
  AuthRefreshResponseSchema,
  AuthSignOutResponseSchema,
  AuthSignInResponseSchema,
  AuthSignUpResponseSchema,
  AuthSimpleMessageResponseSchema,
  AuthSystemResetPasswordResponseSchema,
  AuthVerifyEmailResponseSchema,
} from '@collexionis/lib';
import {
    Body,
    Controller,
    Delete,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Param,
    Post,
    Query,
    Request,
    UnauthorizedException,
    UseGuards,
    ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetUser } from '../decorators/get-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { ComplianceAdminService } from './compliance-admin.service';
import { enforceContract } from '../contracts/auth-contract.enforcer';
import { IndividualService } from './individual.service';

@ApiTags('Individual Auth')
@Controller('individual/auth')
export class IndividualController {
  constructor(
    private readonly individualService: IndividualService,
    private readonly complianceAdminService: ComplianceAdminService,
  ) {}

  @Post('pioneer-lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Captura de email de interesado sin crear cuenta (landing page)' })
  async capturePioneerLead(
    @Body() body: {
      email: string;
      whatsappPhone?: string;
      whatsappConsent?: boolean;
      source?: string;
      locale?: string;
    },
  ) {
    return this.individualService.capturePioneerLead(body);
  }

  @Post('signup')
  @ApiOperation({ summary: 'Registrar usuario individual (collector/seller) en Supabase y crear actor' })
  async signUp(
    @Body(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: false,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    )
    dto: IndividualSignUpDto,
  ) {
    const response = await this.individualService.signUp(dto);
    return enforceContract(AuthSignUpResponseSchema, response, 'auth.individual.signup.response');
  }

  @Post('signin')
  @ApiOperation({ summary: 'Iniciar sesión con email/password y obtener contexto de actor' })
  async signIn(
    @Body(ValidationPipe) dto: SignInDto,
    @Request() req: any,
  ) {
    const ipAddress = req.ip || req.connection?.remoteAddress || '0.0.0.0';
    const userAgent = req.headers['user-agent'] || '';
    const response = await this.individualService.signInWithContext(dto, ipAddress, userAgent);
    return enforceContract(AuthSignInResponseSchema, response, 'auth.individual.signin.response');
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Refrescar sesión con refresh token de Supabase' })
  async refresh(@Body(ValidationPipe) dto: RefreshTokenDto) {
    const response = await this.individualService.refresh(dto.refreshToken);
    return enforceContract(AuthRefreshResponseSchema, response, 'auth.individual.refresh.response');
  }

  @Post('signout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cerrar sesión/invalidate tokens' })
  async signOut(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.signOut(userId);
    return enforceContract(AuthSignOutResponseSchema, response, 'auth.individual.signout.response');
  }

  @Delete('account')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Eliminar la cuenta autenticada y desactivar el vínculo local conservando datos históricos' })
  async deleteAccount(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.deleteAccount(userId);
    return enforceContract(AuthDeleteAccountResponseSchema, response, 'auth.individual.delete-account.response');
  }

  @Delete('users/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Eliminar cuenta por userId (uso interno entre servicios con Authorization Bearer)' })
  async deleteUserBySystem(
    @Headers('authorization') authorization: string,
    @Param('userId') userId: string,
  ) {
    const response = await this.individualService.deleteUserWithInternalAuthorization(authorization, userId);
    return enforceContract(AuthDeleteAccountResponseSchema, response, 'auth.individual.delete-user-by-system.response');
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener usuario actual a partir del access token' })
  async me(@Headers('authorization') authorization?: string) {
    const response = await this.individualService.getCurrentUser(authorization);
    return enforceContract(AuthCurrentUserResponseSchema, response, 'auth.individual.me.response');
  }

  @Get('context')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener contexto de actor (personal/organization) desde access token' })
  context(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    return this.individualService
      .getContextForUser(userId)
      .then((response) => enforceContract(AuthContextResponseSchema, response, 'auth.individual.context.response'));
  }

  @Post('email/verify')
  @ApiOperation({ summary: 'Verificar email con código de 6 dígitos + auto-login' })
  verifyEmail(
    @Body(ValidationPipe) dto: SecureVerifyEmailDto,
    @Request() req: any,
  ) {
    const ipAddress = req.ip || req.connection?.remoteAddress || '0.0.0.0';
    const userAgent = req.headers['user-agent'] || '';
    return this.individualService
      .verifyEmailWithCode(dto, ipAddress, userAgent)
      .then((response) => enforceContract(AuthVerifyEmailResponseSchema, response, 'auth.individual.verify-email.response'));
  }

  @Post('email/resend')
  @ApiOperation({ summary: 'Reenviar código de verificación por email' })
  async resendVerificationCode(@Body(ValidationPipe) dto: SendEmailVerificationDto) {
    const response = await this.individualService.sendVerification(dto.email);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.individual.resend-verification.response');
  }

  @Post('password/reset/request')
  @ApiOperation({ summary: 'Solicitar email de recuperación de contraseña' })
  async requestPasswordReset(@Body(ValidationPipe) dto: RequestPasswordResetDto) {
    const response = await this.individualService.requestPasswordReset(dto.email);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.individual.password-reset.request.response');
  }

  @Post('password/reset/verify')
  @ApiOperation({ summary: 'Validar código de recuperación de contraseña' })
  async verifyPasswordResetCode(@Body(ValidationPipe) dto: VerifyPasswordResetCodeDto) {
    const response = await this.individualService.verifyPasswordResetCode(dto.email, dto.code);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.individual.password-reset.verify.response');
  }

  @Post('password/reset/confirm')
  @ApiOperation({ summary: 'Actualizar contraseña usando email + código de recuperación' })
  async resetPasswordWithCode(@Body(ValidationPipe) dto: ResetPasswordWithCodeDto) {
    const response = await this.individualService.resetPasswordWithCode(dto.email, dto.code, dto.newPassword);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.individual.password-reset.confirm.response');
  }

  @Post('password/reset')
  @ApiOperation({ summary: 'Actualizar contraseña usando service role (flujo admin/backoffice)' })
  async resetPassword(
    @Headers('authorization') authorization: string,
    @Body(ValidationPipe) dto: ResetPasswordDto,
  ) {
    const response = await this.individualService.resetPasswordWithInternalAuthorization(authorization, dto.userId, dto.newPassword);
    return enforceContract(AuthSystemResetPasswordResponseSchema, response, 'auth.individual.password-reset.system.response');
  }

  // ============================================
  // GDPR Compliance Endpoints
  // ============================================

  @Post('gdpr/export')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request personal data export (GDPR Art. 15 - Right to access)' })
  async requestDataExport(
      @Body(ValidationPipe) dto?: RequestDataExportDto,
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.requestDataExport(userId, dto);
    return enforceContract(AuthDataExportResponseSchema, response, 'auth.individual.gdpr.export.request.response');
  }

  @Get('gdpr/export/:exportId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get data export status and download URL' })
  async getDataExportStatus(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
    @Param('exportId') exportId?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.getDataExportStatus(userId, exportId);
    return enforceContract(AuthDataExportStatusResponseSchema, response, 'auth.individual.gdpr.export.status.response');
  }

  @Post('gdpr/delete')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Request account deletion with 30-day grace period (GDPR Art. 17)' })
  async requestDeletion(
      @Body(ValidationPipe) dto?: RequestDeletionDto,
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.requestAccountDeletion(userId, dto);
    return enforceContract(AuthDeletionRequestResponseSchema, response, 'auth.individual.gdpr.delete.request.response');
  }

  @Get('gdpr/delete/:requestId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get deletion request status and grace period info' })
  async getDeletionStatus(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
    @Param('requestId') requestId?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.getDeletionRequestStatus(userId, requestId);
    return enforceContract(AuthDeletionStatusResponseSchema, response, 'auth.individual.gdpr.delete.status.response');
  }

  @Post('gdpr/delete/:requestId/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel pending deletion request (within grace period)' })
  async cancelDeletion(
      @Body(ValidationPipe) dto: CancelDeletionDto,
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
    @Param('requestId') requestId?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.cancelDeletionRequest(userId, requestId, dto);
    return enforceContract(AuthSimpleMessageResponseSchema, response, 'auth.individual.gdpr.delete.cancel.response');
  }

  @Get('gdpr/consents')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all consent records and status' })
  async getConsents(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.getUserConsents(userId);
    return enforceContract(AuthConsentsResponseSchema, response, 'auth.individual.gdpr.consents.response');
  }

  @Post('gdpr/consents/:type')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update consent for specific type (GDPR Art. 7 - Consent evidence)' })
  async updateConsent(
    @GetUser('authUserId') authUserId?: string,
    @GetUser('sub') sub?: string,
    @Param('type') consentType?: string,
    @Body(ValidationPipe) dto?: UpdateConsentDto,
  ) {
    const userId = authUserId || sub;
    if (!userId) {
      throw new UnauthorizedException('Token inválido');
    }
    const response = await this.individualService.updateConsent(userId, consentType, dto);
    return enforceContract(AuthConsentUpdateResponseSchema, response, 'auth.individual.gdpr.consents.update.response');
  }

  @Get('admin/compliance/overview')
  @ApiOperation({ summary: 'System-only compliance overview metrics' })
  async getAdminComplianceOverview(@Headers('authorization') authorization: string) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminComplianceOverview();
    return enforceContract(AuthAdminComplianceOverviewResponseSchema, response, 'auth.individual.admin.compliance-overview.response');
  }

  @Get('admin/compliance/consent-stats')
  @ApiOperation({ summary: 'System-only consent statistics for compliance dashboard' })
  async getAdminConsentStats(@Headers('authorization') authorization: string) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminConsentStats();
    return enforceContract(AuthAdminConsentStatsResponseSchema, response, 'auth.individual.admin.consent-stats.response');
  }

  @Get('admin/compliance/consents/:authUserId')
  @ApiOperation({ summary: 'System-only consent records and audit trail for a user' })
  async getAdminUserConsents(
    @Headers('authorization') authorization: string,
    @Param('authUserId') authUserId: string,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminUserConsents(authUserId);
    return enforceContract(AuthAdminUserConsentsResponseSchema, response, 'auth.individual.admin.user-consents.response');
  }

  @Get('admin/compliance/audit-logs')
  @ApiOperation({ summary: 'System-only audit log query with optional filters' })
  async getAdminAuditLogs(
    @Headers('authorization') authorization: string,
    @Query('severity') severity?: string,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminAuditLogs({ severity, action, from, to, limit });
    return enforceContract(AuthAdminAuditLogsResponseSchema, response, 'auth.individual.admin.audit-logs.response');
  }

  @Get('admin/compliance/login-attempts')
  @ApiOperation({ summary: 'System-only recent login attempts' })
  async getAdminLoginAttempts(
    @Headers('authorization') authorization: string,
    @Query('limit') limit?: string,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminLoginAttempts(limit);
    return enforceContract(AuthAdminLoginAttemptsResponseSchema, response, 'auth.individual.admin.login-attempts.response');
  }

  @Get('admin/compliance/login-stats')
  @ApiOperation({ summary: 'System-only login statistics' })
  async getAdminLoginStats(@Headers('authorization') authorization: string) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminLoginStats();
    return enforceContract(AuthAdminLoginStatsResponseSchema, response, 'auth.individual.admin.login-stats.response');
  }

  @Get('admin/compliance/fraud-alerts')
  @ApiOperation({ summary: 'System-only security events as fraud alerts' })
  async getAdminFraudAlerts(
    @Headers('authorization') authorization: string,
    @Query('limit') limit?: string,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminFraudAlerts(limit);
    return enforceContract(AuthAdminFraudAlertsResponseSchema, response, 'auth.individual.admin.fraud-alerts.response');
  }

  @Get('admin/compliance/deletion-requests')
  @ApiOperation({ summary: 'System-only deletion requests with stats' })
  async getAdminDeletionRequests(@Headers('authorization') authorization: string) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getAdminDeletionRequests();
    return enforceContract(AuthAdminDeletionRequestsResponseSchema, response, 'auth.individual.admin.deletion-requests.response');
  }

  @Post('admin/compliance/breaches/report')
  @ApiOperation({ summary: 'System-only breach report registration (GDPR Art. 33/34)' })
  async reportAdminBreach(
    @Headers('authorization') authorization: string,
    @Body() dto: {
      incidentType: string;
      affectedDataCategories: string[];
      affectedUserCount: number;
      description: string;
      detectedAt: string | Date;
      reportedToAuthority?: boolean;
      authorityName?: string;
    },
    @Request() req: any,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.reportBreach(dto, req?.ip || req?.connection?.remoteAddress);
    return enforceContract(AuthAdminBreachReportResponseSchema, response, 'auth.individual.admin.breaches.report.response');
  }

  @Get('admin/compliance/breaches/pending')
  @ApiOperation({ summary: 'System-only pending/overdue breach notifications list' })
  async getAdminPendingBreaches(@Headers('authorization') authorization: string) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.getPendingBreachNotifications();
    return enforceContract(AuthAdminBreachPendingResponseSchema, response, 'auth.individual.admin.breaches.pending.response');
  }

  @Post('admin/compliance/breaches/:eventId/reported')
  @ApiOperation({ summary: 'System-only mark breach as reported to authority' })
  async markAdminBreachReported(
    @Headers('authorization') authorization: string,
    @Param('eventId') eventId: string,
  ) {
    this.complianceAdminService.validateInternalAuthorization(authorization);
    const response = await this.complianceAdminService.markBreachAsReported(eventId);
    return enforceContract(AuthAdminBreachMarkReportedResponseSchema, response, 'auth.individual.admin.breaches.reported.response');
  }
}

