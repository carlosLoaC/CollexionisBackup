
/* eslint-disable no-unused-vars */

/**
 * EMAIL CONTROLLER
 * Endpoints para enviar emails administrativos
 */

import { EmailResponse } from '@collexionis/lib';
import {
    ActorUpgradedEmailDto,
    CongratulationsEmailDto,
    InvitationEmailDto,
    PasswordResetEmailDto,
    SendVerificationCodeDto,
    TeamWelcomeEmailDto,
    TransactionCompletedEmailDto,
    VerificationEmailDto,
    WelcomeEmailDto,
    WelcomePioneerEmailDto,
} from '@collexionis/lib/dtos/email.dto';
import {
    BadRequestException,
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    Post,
  ValidationPipe,
    UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EmailService } from './email.service';
import { EmailInternalAuthGuard } from './guards/email-internal-auth.guard';

@ApiTags('Email')
@Controller('email')
@UseGuards(EmailInternalAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  /**
   * POST /email/verification
   * Enviar email de verificación
   */
  @Post('verification')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send verification email',
    description: 'Send verification email with manual code (optional CTA link)'
  })
  @ApiBody({ type: VerificationEmailDto })
  @ApiResponse({ status: 200, description: 'Verification email sent successfully' })
  async sendVerification(@Body() body: VerificationEmailDto): Promise<EmailResponse> {
    return this.emailService.sendVerificationEmail(
      body.email,
      body.code,
      body.verificationUrl,
      body.name,
      body.expiresIn,
    );
  }

  /**
   * POST /email/send-verification-code
   * Enviar código de verificación de 6 dígitos
   * Usado por AuthService después de signup
   */
  @Post('send-verification-code')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send verification code (6-digit)',
    description: 'Send 6-digit verification code for manual email verification'
  })
  @ApiBody({ type: SendVerificationCodeDto })
  @ApiResponse({ status: 200, description: 'Verification code sent successfully' })
  async sendVerificationCode(@Body() body: SendVerificationCodeDto): Promise<EmailResponse> {
    return this.emailService.sendVerificationCode(body.email, body.code);
  }

  /**
   * POST /email/welcome
   * Enviar email de bienvenida
   */
  @Post('welcome')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send welcome email',
    description: 'Send welcome email to new user'
  })
  @ApiBody({ type: WelcomeEmailDto })
  @ApiResponse({ status: 200, description: 'Welcome email sent successfully' })
  async sendWelcome(@Body() body: WelcomeEmailDto): Promise<EmailResponse> {
    return this.emailService.sendWelcomeEmail(body.email, body.name, body.actorType);
  }

  /**
   * POST /email/welcome-pioneer
   * Enviar email especial de bienvenida para Coleccionistas Pioneros
   */
  @Post('welcome-pioneer')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send pioneer welcome email',
    description: 'Send special welcome email to first-wave pioneer collectors'
  })
  @ApiBody({ type: WelcomePioneerEmailDto })
  @ApiResponse({ status: 200, description: 'Pioneer welcome email sent successfully' })
  async sendWelcomePioneer(@Body() body: WelcomePioneerEmailDto): Promise<EmailResponse> {
    return this.emailService.sendWelcomePioneerEmail(body.email, body.name, body.includeWhatsAppGroup === true);
  }

  /**
   * POST /email/invitation
   * Enviar email de invitación
   */
  @Post('invitation')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send invitation email',
    description: 'Send invitation email to join team or organization'
  })
  @ApiBody({ type: InvitationEmailDto })
  @ApiResponse({ status: 200, description: 'Invitation email sent successfully' })
  async sendInvitation(@Body() body: InvitationEmailDto): Promise<EmailResponse> {
    return this.emailService.sendInvitationEmail(
      body.email,
      body.invitedBy,
      body.actorName,
      body.role,
      body.token,
    );
  }

  /**
   * POST /email/password-reset
   * Enviar email de reset de contraseña
   */
  @Post('password-reset')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send password reset email',
    description: 'Send password reset email with manual code (optional CTA link)'
  })
  @ApiBody({ type: PasswordResetEmailDto })
  @ApiResponse({ status: 200, description: 'Password reset email sent successfully' })
  async sendPasswordReset(@Body() body: PasswordResetEmailDto): Promise<EmailResponse> {
    return this.emailService.sendPasswordResetEmail(
      body.email,
      body.code,
      body.resetUrl,
      body.name,
      body.expiresIn,
    );
  }

  /**
   * POST /email/transaction-completed
   * Notificar transacción completada
   */
  @Post('transaction-completed')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send transaction completed email',
    description: 'Notify buyer and seller about completed transaction'
  })
  @ApiBody({ type: TransactionCompletedEmailDto })
  @ApiResponse({ status: 200, description: 'Transaction email sent successfully' })
  async sendTransactionCompleted(@Body() body: TransactionCompletedEmailDto): Promise<EmailResponse> {
    return this.emailService.sendTransactionCompletedEmail(
      body.email,
      body.transactionId,
      body.details,
    );
  }

  /**
   * POST /email/actor-upgraded
   * Notificar upgrade de actor
   */
  @Post('actor-upgraded')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send actor upgraded email',
    description: 'Notify user about actor type upgrade'
  })
  @ApiBody({ type: ActorUpgradedEmailDto })
  @ApiResponse({ status: 200, description: 'Actor upgrade email sent successfully' })
  async sendActorUpgraded(@Body() body: ActorUpgradedEmailDto): Promise<EmailResponse> {
    return this.emailService.sendActorUpgradedEmail(
      body.email,
      body.name,
      body.oldType,
      body.newType,
    );
  }

  /**
   * POST /email/team-welcome
   * Enviar bienvenida al equipo de trabajo
   */
  @Post('team-welcome')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send team welcome email',
    description: 'Welcome new team member'
  })
  @ApiBody({ type: TeamWelcomeEmailDto })
  @ApiResponse({ status: 200, description: 'Team welcome email sent successfully' })
  async sendTeamWelcome(@Body() body: TeamWelcomeEmailDto): Promise<EmailResponse> {
    return this.emailService.sendTeamWelcomeEmail(
      body.email,
      body.name,
      body.role,
    );
  }

  /**
   * POST /email/congratulations
   * Enviar email de felicitaciones
   */
  @Post('congratulations')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send congratulations email',
    description: 'Send congratulations email for achievements or milestones'
  })
  @ApiBody({ type: CongratulationsEmailDto })
  @ApiResponse({ status: 200, description: 'Congratulations email sent successfully' })
  async sendCongratulations(@Body() body: CongratulationsEmailDto): Promise<EmailResponse> {
    return this.emailService.sendCongratulationsEmail(
      body.email,
      body.name,
      body.achievement,
      body.message,
    );
  }

  /**
   * GET /email/templates
   * Listar templates disponibles
   */
  @Get('templates')
  @ApiOperation({
    summary: 'List available templates',
    description: 'Get list of all available email templates'
  })
  @ApiResponse({
    status: 200,
    description: 'List of templates',
    type: [String]
  })
  async listTemplates(): Promise<string[]> {
    return this.emailService.listTemplates();
  }

  /**
   * GET /email/templates/:name
   * Obtener template específico
   */
  @Get('templates/:name')
  @ApiOperation({
    summary: 'Get specific template',
    description: 'Get details of a specific email template'
  })
  @ApiResponse({ status: 200, description: 'Template details' })
  @ApiResponse({ status: 400, description: 'Template not found' })
  async getTemplate(@Param('name') name: string) {
    const template = this.emailService.getTemplate(name);
    if (!template) {
      throw new BadRequestException(`Template not found: ${name}`);
    }
    return template;
  }

  /**
   * POST /email/reload-templates
   * Recargar templates (admin only)
   */
  @Post('reload-templates')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reload templates',
    description: 'Reload email templates from disk (admin only)'
  })
  @ApiResponse({ status: 200, description: 'Templates reloaded successfully' })
  async reloadTemplates() {
    this.emailService.reloadTemplates();
    return { success: true, message: 'Templates reloaded' };
  }

  /**
   * GET /email/health
   * Health check y estado de templates
   */
  @Get('health')
  async health() {
    return this.emailService.health();
  }
}


