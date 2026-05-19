/**
 * EMAIL SERVICE
 * Servicio de emails unitario basado en templates específicos
 * Cada template tiene su propio método dedicado
 */

import { EmailProvider, EmailResponse, EmailTemplate, EmailType } from '@collexionis/lib';
import {
    BadRequestException,
    Injectable,
    Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { existsSync, readFileSync } from 'fs';
import Handlebars from 'handlebars';
import * as nodemailer from 'nodemailer';
import type { Attachment } from 'nodemailer/lib/mailer';
import { join } from 'path';
import SibApiV3Sdk from 'sib-api-v3-sdk';

type BrevoResponse = {
  messageId?: string;
};

type BrevoSendPayload = {
  sender: {
    email: string;
    name: string;
  };
  to: Array<{ email: string }>;
  subject: string;
  htmlContent: string;
  textContent?: string;
  cc?: Array<{ email: string }>;
  bcc?: Array<{ email: string }>;
  replyTo?: { email: string };
};

type BrevoTransactionalApi = {
  sendTransacEmail: (payload: BrevoSendPayload) => Promise<BrevoResponse>;
};

// ============================================
// EMAIL SERVICE
// ============================================

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;
  private templates: Map<string, EmailTemplate> = new Map();
  private provider: EmailProvider;
  private rateLimitMap: Map<string, { count: number; resetTime: number }> = new Map();
  private rateLimitMax: number;
  private rateLimitWindowMs: number;
  private redisRateLimiter?: Ratelimit;
  private templateBasePaths: string[] = [];
  private readonly config: ConfigService;
  private brevoApiInstance: BrevoTransactionalApi | null = null;

  constructor(config: ConfigService) {
    this.config = config;
    this.initializeHandlebarsHelpers();
    this.rateLimitMax = Number(this.config.get('EMAIL_RATE_LIMIT_PER_EMAIL')) || 5;
    this.rateLimitWindowMs = Number(this.config.get('EMAIL_RATE_LIMIT_WINDOW_MS')) || 3600000;
    this.templateBasePaths = this.buildTemplateBasePaths();
    this.initializeProvider();
    this.loadTemplates();
    this.redisRateLimiter = this.buildRedisRateLimiter();
  }

  private initializeHandlebarsHelpers(): void {
    if (!Handlebars.helpers.eq) {
      Handlebars.registerHelper('eq', (a: unknown, b: unknown) => a === b);
    }
  }

  private buildTemplateBasePaths(): string[] {
    const configured = this.config.get<string>('EMAIL_TEMPLATES_PATH');
    const candidates = [
      configured,
      join(__dirname, 'templates'),
      // Monorepo-safe paths (Render runs from repo root)
      join(process.cwd(), 'services', 'domains', 'email', 'src', 'templates'),
      join(process.cwd(), 'services', 'domains', 'email', 'dist', 'templates'),
      join(process.cwd(), 'src', 'templates'),
      join(process.cwd(), 'dist', 'templates'),
    ].filter(Boolean) as string[];

    return Array.from(new Set(candidates));
  }

  private buildRedisRateLimiter(): Ratelimit | undefined {
    const redisUrl = this.config.get<string>('UPSTASH_REDIS_REST_URL');
    const redisToken = this.config.get<string>('UPSTASH_REDIS_REST_TOKEN');

    if (!redisUrl || !redisToken) {
      return undefined;
    }

    try {
      const redis = new Redis({ url: redisUrl, token: redisToken });
      return new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(this.rateLimitMax, `${this.rateLimitWindowMs} ms`),
        analytics: false,
        prefix: 'email:ratelimit',
      });
    } catch (error) {
      const isProd = this.config.get<string>('NODE_ENV') === 'production';
      const message = this.getErrorMessage(error);
      if (isProd) {
        throw new Error(`Upstash Redis rate limiting is required in production but failed to initialize: ${message}`);
      }

      this.logger.warn(`Falling back to in-memory rate limiting: ${message}`);
      return undefined;
    }
  }

  /**
   * Inicializar proveedor de email según configuración
   */
  private initializeProvider(): void {
    const provider = this.config.get('EMAIL_PROVIDER', 'smtp').toLowerCase();

    switch (provider) {
      case 'brevo':
        this.provider = EmailProvider.BREVO;
        this.initializeBrevo();
        break;
      case 'sendgrid':
        this.provider = EmailProvider.SENDGRID;
        this.initializeSendGrid();
        break;
      case 'ses':
        this.provider = EmailProvider.AWS_SES;
        this.initializeAwsSES();
        break;
      case 'resend':
        this.provider = EmailProvider.RESEND;
        this.initializeResend();
        break;
      default:
        this.provider = EmailProvider.SMTP;
        this.initializeSMTP();
    }

    if (provider === EmailProvider.SMTP && !this.transporter) {
      throw new Error(`Email transporter not initialized for provider ${provider}`);
    }

    this.logger.log(`Email provider initialized: ${this.provider}`);
  }

  private getAppUrl(): string {
    /**
     * 1. Check explicit env vars (highest priority)
     * 2. Use centralized web URL from lib (handles NODE_ENV + RENDER_EXTERNAL_URL)
     * 3. Fallback to localhost
     *
     * In development: http://${IP_ADDRESS}:5173 (mobile/web port)
     * In production: https://app.collexionis.com (or RENDER_EXTERNAL_URL)
     */
    const explicit = (
      this.config.get('APP_URL') ||
      this.config.get('WEB_URL') ||
      this.config.get('NEXT_PUBLIC_SITE_URL')
    );

    if (explicit) {
      return explicit;
    }

    // Use centralized: getServiceUrl('web') for frontend base URL
    // For email links, typically we want the web app, not the auth service
    // So we construct a fallback: production with known host, or dev with IP
    try {
      // Try to get web URL from lib (if available)
      // For now, we'll construct it similar to service URLs
      const ipAddress = process.env.IP_ADDRESS || 'localhost';
      const port = 5173; // Next.js dev/prod port
      const protocol = process.env.NODE_ENV === 'production' ? 'https' : 'http';
      return `${protocol}://${ipAddress}:${port}`;
    } catch {
      // Absolute fallback
      return 'http://localhost:5173';
    }
  }

  private getFromAddress(): string {
    const senderEmail = this.config.get('EMAIL_FROM') || 'noreply@collexionis.com';
    const senderName = this.config.get('SENDER_NAME') || 'Collexionis';
    return `${senderName} <${senderEmail}>`;
  }

  private getSupportEmail(): string {
    const configured = String(this.config.get('SUPPORT_EMAIL') || '').trim();
    if (configured && configured.includes('@')) return configured;

    const from = String(this.config.get('EMAIL_FROM') || '').trim();
    if (from && from.includes('@')) return from;

    return 'support@collexionis.com';
  }

  private getBrandLogoUrl(): string {
    const configured = String(this.config.get('EMAIL_BRAND_LOGO_URL') || '').trim();
    if (configured) return configured;
    const base = String(this.config.get('EMAIL_BRAND_ASSET_BASE_URL') || '').trim() || 'https://collexionis.com';
    return `${base.replace(/\/+$/, '')}/brand/logo-cx.png`;
  }

  private getBrandWordmarkUrl(): string {
    const configured = String(this.config.get('EMAIL_BRAND_WORDMARK_URL') || '').trim();
    if (configured) return configured;
    const base = String(this.config.get('EMAIL_BRAND_ASSET_BASE_URL') || '').trim() || 'https://collexionis.com';
    return `${base.replace(/\/+$/, '')}/brand/wordmark-tight.png`;
  }

  private getBrandTagline(): string {
    return 'De coleccionistas, para coleccionistas.';
  }

  private getWhatsAppGroupUrl(): string | null {
    const configured = String(this.config.get('PIONEER_WHATSAPP_GROUP_URL') || '').trim();
    return configured || null;
  }

  /** Inyecta variables de brand compartidas en todos los templates */
  private brandVars(): Record<string, string> {
    return {
      brandLogoUrl: this.getBrandLogoUrl(),
      brandWordmarkUrl: this.getBrandWordmarkUrl(),
      brandTagline: this.getBrandTagline(),
      supportEmail: this.getSupportEmail(),
    };
  }

  private getPlayStoreUrl(): string | null {
    const explicit = String(this.config.get('PLAY_STORE_URL') || '').trim();
    if (explicit) return explicit;

    const packageName = String(this.config.get('PLAY_ANDROID_PACKAGE_NAME') || '').trim();
    if (!packageName) return null;
    return `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageName)}`;
  }

  private getPlayActivationUrl(): string | null {
    const url = String(this.config.get('PLAY_TESTER_ACTIVATION_URL') || '').trim();
    return url || null;
  }

  private getPioneerMonthlyTokens(): number {
    const raw = Number(this.config.get('PIONEER_MONTHLY_SCANNER_TOKENS'));
    if (!Number.isFinite(raw) || raw <= 0) return 500;
    return Math.floor(raw);
  }

  /**
   * SMTP Transport
   */
  private initializeSMTP(): void {
    this.transporter = nodemailer.createTransport({
      host: this.config.get('SMTP_HOST', 'localhost'),
      port: this.config.get('SMTP_PORT', 1025),
      secure: this.config.get('SMTP_SECURE', false),
      auth: this.config.get('SMTP_USER')
        ? {
            user: this.config.get('SMTP_USER'),
            pass: this.config.get('SMTP_PASS'),
          }
        : undefined,
      from: this.getFromAddress(),
    });
  }

  /**
   * Brevo (Sendinblue) Transport
   */
  private initializeBrevo(): void {
    if (this.config.get('BREVO_DISABLE') === true || this.config.get('BREVO_DISABLE') === 'true') {
      throw new Error('Brevo provider is disabled via BREVO_DISABLE flag');
    }

    const brevoApiKeyRaw =
      this.config.get<string>('BREVO_API_KEY') ||
      this.config.get<string>('BREVO_API_V3_KEY') ||
      this.config.get<string>('SENDINBLUE_API_KEY');
    const brevoApiKey = String(brevoApiKeyRaw || '').trim();

    if (!brevoApiKey) {
      this.logger.error('BREVO_API_KEY not configured');
      throw new Error('BREVO_API_KEY environment variable is required for Brevo email provider');
    }

    if (/^xsmtpsib-/i.test(brevoApiKey)) {
      throw new Error(
        'BREVO_API_KEY looks like an SMTP key (xsmtpsib-...). This service uses Brevo REST API and requires an API v3 key (xkeysib-...).',
      );
    }

    if (!/^xkeysib-/i.test(brevoApiKey)) {
      this.logger.warn('BREVO_API_KEY does not match expected xkeysib- prefix; Brevo may reject the request');
    }

    SibApiV3Sdk.ApiClient.instance.authentications['api-key'].apiKey = brevoApiKey;
    SibApiV3Sdk.ApiClient.instance.basePath = 'https://api.brevo.com/v3';
    this.brevoApiInstance = new SibApiV3Sdk.TransactionalEmailsApi() as BrevoTransactionalApi;
    this.logger.log('Brevo API (REST) initialized');
  }

  /**
   * SendGrid Transport
   */
  private initializeSendGrid(): void {
    throw new Error('SendGrid provider requires async initialization and is not supported in classic build mode. Use SMTP or Brevo.');
  }

  /**
   * AWS SES Transport
   */
  private initializeAwsSES(): void {
    throw new Error('AWS SES provider requires async initialization and is not supported in classic build mode. Use SMTP or Brevo.');
  }

  /**
   * Resend Transport
   */
  private initializeResend(): void {
    throw new Error('Resend provider requires async initialization and is not supported in classic build mode. Use SMTP or Brevo.');
  }

  /**
   * Cargar templates desde archivos
   */
  private loadTemplates(): void {
    const templateFiles = {
      [EmailType.VERIFICATION]: 'Verification.hbs',
      [EmailType.PASSWORD_RESET]: 'PasswordReset.hbs',
      [EmailType.INVITATION]: 'Invitation.hbs',
      [EmailType.TRANSACTION_COMPLETED]: 'TransactionCompleted.hbs',
      [EmailType.ACTOR_UPGRADE]: 'ActorUpgrade.hbs',
      [EmailType.WELCOME]: 'Welcome.hbs',
      [EmailType.WELCOME_PIONEER]: 'WelcomePioneer.hbs',
      [EmailType.CONGRATULATIONS]: 'Congratulations.hbs',
      [EmailType.TEAM_WELCOME]: 'TeamWelcome.hbs',
    };

    for (const [type, filename] of Object.entries(templateFiles)) {
      try {
        const filePath = this.resolveTemplatePath(filename);
        const html = readFileSync(filePath, 'utf-8');
        this.templates.set(type, {
          name: type,
          subject: this.extractSubject(html),
          html,
        });
      } catch (error) {
        throw new Error(`Template not found (${filename}): ${this.getErrorMessage(error)}`);
      }
    }
  }

  private resolveTemplatePath(filename: string): string {
    for (const basePath of this.templateBasePaths) {
      const candidate = join(basePath, filename);
      if (existsSync(candidate)) {
        return candidate;
      }
    }

    throw new Error(
      `Template file ${filename} not found in any of: ${this.templateBasePaths.join(', ')}`,
    );
  }

  /**
   * Extraer subject del template
   */
  private extractSubject(html: string): string {
    const match = html.match(/<!--\s*subject:\s*(.+?)\s*-->/i);
    return match ? match[1] : 'Notificación de Collexionis';
  }

  /**
   * Compilar template con variables
   */
  private compileTemplate(template: EmailTemplate, variables: Record<string, unknown> = {}): string {
    try {
      const handlebarsTemplate = Handlebars.compile(template.html);
      return handlebarsTemplate(variables);
    } catch (error) {
      const message = this.getErrorMessage(error);
      this.logger.error(`Template compilation error: ${message}`);
      return template.html;
    }
  }

  private toPlainText(html: string): string {
    return html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<\/tr>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\r/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /**
   * Validar rate limiting
   */
  private async checkRateLimit(email: string): Promise<void> {
    if (this.redisRateLimiter) {
      const result = await this.redisRateLimiter.limit(email);
      if (!result.success) {
        throw new BadRequestException(
          `Rate limit exceeded for ${email}. Try again in ${Math.ceil(
            (result.reset - Date.now()) / 1000,
          )}s`,
        );
      }
      return;
    }

    const now = Date.now();
    const record = this.rateLimitMap.get(email);

    if (!record || now > record.resetTime) {
      this.rateLimitMap.set(email, { count: 1, resetTime: now + this.rateLimitWindowMs });
      return;
    }

    if (record.count >= this.rateLimitMax) {
      throw new BadRequestException(`Rate limit exceeded for ${email}`);
    }

    record.count++;
  }

  /**
   * Envío centralizado basado en template específico
   */
  private async sendTemplateEmail(params: {
    to: string | string[];
    template: EmailType;
    subject: string;
    variables: Record<string, unknown>;
  }): Promise<EmailResponse> {
    const { to, template, subject, variables } = params;
    this.logger.debug(`[SEND] to=${this.safeStringify(to)} template=${template}`);

    if (!to) {
      throw new BadRequestException('Email recipient required');
    }

    const recipients = Array.isArray(to) ? to : [to];
    for (const recipient of recipients) {
      await this.checkRateLimit(recipient);
    }

    const templateDef = this.templates.get(template);
    if (!templateDef) {
      throw new BadRequestException(`Email template not found: ${template}`);
    }

    const html = this.compileTemplate(templateDef, variables);
    if (!html) {
      throw new BadRequestException('Email body (html) is required');
    }

    const from = this.getFromAddress();
    return this.sendViaBrevo({
      from,
      to,
      subject,
      html,
      text: this.toPlainText(html),
    });
  }

  /**
   * Enviar email mediante Brevo API
   */
  private async sendViaBrevo(emailPayload: {
    from: string;
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    cc?: string[];
    bcc?: string[];
    replyTo?: string;
    attachments?: Attachment[];
  }): Promise<EmailResponse> {
    if (!this.brevoApiInstance) {
      throw new Error('Brevo API not initialized');
    }

    try {
      const fromMatch = emailPayload.from.match(/^(.+?)\s*<(.+?)>$/);
      const fromEmail = fromMatch ? fromMatch[2] : emailPayload.from;
      const fromName = fromMatch ? fromMatch[1].trim() : 'Collexionis';

      const toAddresses = Array.isArray(emailPayload.to)
        ? emailPayload.to
        : [emailPayload.to];

      const sendSmtpEmail = {
        sender: {
          email: fromEmail,
          name: fromName,
        },
        to: toAddresses.map((email) => ({ email })),
        subject: emailPayload.subject,
        htmlContent: emailPayload.html,
        ...(emailPayload.text && { textContent: emailPayload.text }),
        ...(emailPayload.cc && emailPayload.cc.length > 0 && {
          cc: emailPayload.cc.map((email) => ({ email })),
        }),
        ...(emailPayload.bcc && emailPayload.bcc.length > 0 && {
          bcc: emailPayload.bcc.map((email) => ({ email })),
        }),
        ...(emailPayload.replyTo && {
          replyTo: { email: emailPayload.replyTo },
        }),
      };

      this.logger.debug(`[BREVO] Sending to ${toAddresses.join(',')}`);
      const response = await this.brevoApiInstance.sendTransacEmail(sendSmtpEmail);

      this.logger.log(
        `Email sent to ${toAddresses.join(',')} via Brevo (${response.messageId})`,
      );

      return {
        success: true,
        messageId: response.messageId || 'brevo-api',
        timestamp: new Date(),
        provider: EmailProvider.BREVO,
      };
    } catch (error) {
      const brevoError =
        (error as { response?: { body?: unknown } })?.response?.body ?? error;
      const message = this.getErrorMessage(brevoError);
      this.logger.error(`Brevo API error: ${message}`);
      throw new BadRequestException(`Failed to send email via Brevo: ${message}`);
    }
  }

  private safeStringify(data: unknown): string {
    try {
      return JSON.stringify(data);
    } catch {
      return String(data);
    }
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }

    if (typeof error === 'string') {
      return error;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return 'Unknown error';
    }
  }

  /**
   * ==========================================
   * MÉTODOS UNITARIOS POR TEMPLATE
   * ==========================================
   */

  async sendVerificationEmail(
    email: string,
    code: string,
    verificationUrl: string | undefined,
    name: string,
    expiresIn = '24 horas',
  ): Promise<EmailResponse> {
    const playStoreUrl = this.getPlayStoreUrl();
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.VERIFICATION,
      subject: 'Verifica tu email en Collexionis',
      variables: {
        ...this.brandVars(),
        email,
        name,
        code,
        verificationUrl,
        expiresIn,
        playStoreUrl,
        hasPlayStoreUrl: Boolean(playStoreUrl),
      },
    });
  }

  async sendWelcomeEmail(email: string, name: string, actorType?: string): Promise<EmailResponse> {
    const dashboardUrl = `${this.getAppUrl()}/dashboard`;
    const playStoreUrl = this.getPlayStoreUrl();
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.WELCOME,
      subject: `¡Bienvenido a Collexionis, ${name}!`,
      variables: {
        email,
        name,
        ...this.brandVars(),
        actorType: actorType || 'usuario',
        dashboardUrl,
        playStoreUrl,
        hasPlayStoreUrl: Boolean(playStoreUrl),
      },
    });
  }

  async sendWelcomePioneerEmail(
    email: string,
    name: string,
    includeWhatsAppGroup = false,
  ): Promise<EmailResponse> {
    const whatsappGroupUrl = includeWhatsAppGroup ? this.getWhatsAppGroupUrl() : null;
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.WELCOME_PIONEER,
      subject: `¡Bienvenido, Coleccionista Pionero!`,
      variables: {
        email,
        name,
        ...this.brandVars(),
        whatsappGroupUrl,
        hasWhatsAppGroupUrl: Boolean(whatsappGroupUrl),
        pioneerMonthlyTokens: this.getPioneerMonthlyTokens(),
      },
    });
  }

  async sendInvitationEmail(
    email: string,
    invitedBy: string,
    actorName: string,
    role: string,
    token: string,
  ): Promise<EmailResponse> {
    const acceptUrl = `${this.config.get('APP_URL')}/invitations/${token}/accept`;

    return this.sendTemplateEmail({
      to: email,
      template: EmailType.INVITATION,
      subject: `${invitedBy} te invita a colaborar en ${actorName}`,
      variables: {
        ...this.brandVars(),
        email,
        invitedBy,
        actorName,
        role,
        acceptUrl,
        expiresIn: '7 días',
      },
    });
  }

  async sendPasswordResetEmail(
    email: string,
    code: string,
    resetUrl: string | undefined,
    name: string,
    expiresIn = '1 hora',
  ): Promise<EmailResponse> {
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.PASSWORD_RESET,
      subject: 'Reestablece tu contraseña en Collexionis',
      variables: {
        ...this.brandVars(),
        email,
        name,
        code,
        resetUrl,
        expiresIn,
      },
    });
  }

  // Compatibilidad con servicios existentes
  async sendPasswordRecoveryEmail(email: string, name: string, recoveryLink: string): Promise<EmailResponse> {
    return this.sendPasswordResetEmail(email, 'N/A', recoveryLink, name);
  }

  async sendCedulaVerificationEmail(
    email: string,
    name: string,
    token: string,
    cedulaNumber: string,
  ): Promise<EmailResponse> {
    const appUrl = this.getAppUrl();
    const verificationUrl = `${appUrl}/verify-cedula?token=${token}`;
    const subject = 'Verifica tu cédula en Collexionis';
    const html = `
      <p>Hola ${name || ''},</p>
      <p>Hemos recibido tu solicitud para verificar la cédula <strong>${cedulaNumber}</strong>.</p>
      <p>Para continuar, confirma tu identidad haciendo clic en el siguiente enlace:</p>
      <p><a href="${verificationUrl}">Verificar cédula</a></p>
      <p>Si no realizaste esta solicitud, puedes ignorar este mensaje.</p>
    `;
    const from = this.getFromAddress();
    return this.sendViaBrevo({ from, to: email, subject, html });
  }

  async sendOfferCreatedEmail(
    sellerEmail: string,
    itemTitle: string,
    buyerName: string,
    price: number,
    offerUrl: string,
  ): Promise<EmailResponse> {
    const from = this.getFromAddress();
    return this.sendViaBrevo({
      from,
      to: sellerEmail,
      subject: `Nueva oferta para ${itemTitle}`,
      html: `<p>${buyerName} ha hecho una oferta de $${price} por ${itemTitle}. <a href="${offerUrl}">Ver oferta</a></p>`,
    });
  }

  async sendOfferAcceptedEmail(
    buyerEmail: string,
    itemTitle: string,
    sellerName: string,
    price: number,
    transactionUrl: string,
  ): Promise<EmailResponse> {
    const from = this.getFromAddress();
    return this.sendViaBrevo({
      from,
      to: buyerEmail,
      subject: `¡Tu oferta ha sido aceptada! ${itemTitle}`,
      html: `<p>¡Felicidades! ${sellerName} ha aceptado tu oferta de $${price} por ${itemTitle}. <a href="${transactionUrl}">Ver transacción</a></p>`,
    });
  }

  async sendTestEmail(email: string): Promise<EmailResponse> {
    const appUrl = this.getAppUrl();
    const from = this.getFromAddress();
    return this.sendViaBrevo({
      from,
      to: email,
      subject: 'Email de prueba de Collexionis',
      html: `<p>Hola, este es un email de prueba enviado desde Collexionis.</p><p>Puedes visitar ${appUrl} para continuar navegando.</p>`,
    });
  }

  async sendOfferRejectedEmail(
    buyerEmail: string,
    itemTitle: string,
    sellerName: string,
  ): Promise<EmailResponse> {
    const from = this.getFromAddress();
    return this.sendViaBrevo({
      from,
      to: buyerEmail,
      subject: `Oferta rechazada: ${itemTitle}`,
      html: `<p>Lo sentimos, ${sellerName} ha rechazado tu oferta para ${itemTitle}.</p>`,
    });
  }

  async sendTransactionCompletedEmail(
    email: string,
    transactionId: string,
    details: string,
  ): Promise<EmailResponse> {
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.TRANSACTION_COMPLETED,
      subject: `Transacción ${transactionId} completada`,
      variables: {
        ...this.brandVars(),
        transactionId,
        details,
      },
    });
  }

  async sendActorUpgradedEmail(
    email: string,
    name: string,
    oldType: string,
    newType: string,
  ): Promise<EmailResponse> {
    const dashboardUrl = `${this.getAppUrl()}/dashboard`;
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.ACTOR_UPGRADE,
      subject: `Tu perfil ha sido actualizado a ${newType}`,
      variables: {
        ...this.brandVars(),
        name,
        oldType,
        newType,
        dashboardUrl,
      },
    });
  }

  async sendTeamWelcomeEmail(
    email: string,
    name: string,
    role: string,
  ): Promise<EmailResponse> {
    const dashboardUrl = `${this.getAppUrl()}/dashboard`;
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.TEAM_WELCOME,
      subject: '¡Bienvenido al equipo Collexionis!',
      variables: {
        ...this.brandVars(),
        name,
        role,
        dashboardUrl,
      },
    });
  }

  async sendCongratulationsEmail(
    email: string,
    name: string,
    achievement: string,
    message?: string,
  ): Promise<EmailResponse> {
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.CONGRATULATIONS,
      subject: '¡Felicitaciones!',
      variables: {
        ...this.brandVars(),
        name,
        achievement,
        message,
      },
    });
  }

  /**
   * ==========================================
   * UTILIDADES
   * ==========================================
   */

  getTemplate(templateName: string): EmailTemplate | undefined {
    return this.templates.get(templateName);
  }

  listTemplates(): string[] {
    return Array.from(this.templates.keys());
  }

  reloadTemplates(): void {
    this.templates.clear();
    this.loadTemplates();
    this.logger.log('Templates reloaded');
  }

  async sendVerificationCode(email: string, code: string): Promise<EmailResponse> {
    /**
     * Enviar código de 6 dígitos para verificación manual
     * Usado por flujo de registración: signup → verificación con código → auto-login
     *
     * Seguridad:
     * - Código bindeado al email
     * - TTL 10 minutos (backend valida)
     * - No incluir URL de verificación automática (flujo manual seguro)
     */
    const playStoreUrl = this.getPlayStoreUrl();
    return this.sendTemplateEmail({
      to: email,
      template: EmailType.VERIFICATION,
      subject: 'Tu código de verificación - Collexionis',
      variables: {
        ...this.brandVars(),
        email,
        code,
        expiresIn: '10 minutos',
        playStoreUrl,
        hasPlayStoreUrl: Boolean(playStoreUrl),
      },
    });
  }

  async health() {
    const templates = this.listTemplates();
    return {
      status: 'ok',
      provider: this.provider,
      templatesLoaded: templates,
      rateLimit: {
        max: this.rateLimitMax,
        windowMs: this.rateLimitWindowMs,
        distributed: Boolean(this.redisRateLimiter),
      },
    };
  }
}
