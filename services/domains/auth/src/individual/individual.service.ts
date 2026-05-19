import {
    IndividualSignUpDto,
    SignInDto,
    VerificationResponseDto,
    VerifyEmailWithCodeDto
} from '@collexionis/lib/dtos';
import { HttpService } from '@nestjs/axios';
import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import { createHmac, timingSafeEqual } from 'crypto';
import { ActorOrchestrationService } from '../actor/actor-orchestration.service';
import { PrismaService } from '../prisma.service';
import { SupabaseService } from '../supabase.service';
import { AuditLoggingService } from '../audit-logging.service';
import { emitAuthEvent, fireAndForget, withColdStartRetry } from '@collexionis/lib/utils';
import { ConsentService } from './consent.service';
import { DataExportService } from './data-export.service';
import { DeletionService } from './deletion.service';
import { PasswordResetCodeRecord, VerificationCodeRecord } from '../types/auth-verification.types';

type ActorContext = {
  id: string;
  actorType: string;
  role?: string;
  profileId?: string | null;
  organizationId?: string | null;
  status?: string;
  profile?: unknown;
  organization?: unknown;
  memberships?: unknown[];
};

type MembershipContext = {
  id: string;
  role?: string;
  actor?: {
    id?: string;
    actorType?: string;
    profileId?: string | null;
    status?: string;
    profile?: unknown;
  };
  organizationActor?: {
    id?: string;
    organizationId?: string | null;
    profileId?: string | null;
    status?: string;
    organization?: unknown;
  };
};

type ActorQueryContext = {
  id: string;
  actorType: string;
  role?: string;
  profileId?: string | null;
  organizationId?: string | null;
  status?: string;
  profile?: unknown;
  organization?: unknown;
  memberships?: unknown[];
  createdAt?: Date;
};

@Injectable()
export class IndividualService {
  private readonly logger = new Logger(IndividualService.name);
  private readonly verificationCodeTtlMs = 10 * 60 * 1000;
  private readonly verificationCooldownMs = 60 * 1000;
  private readonly maxVerificationAttempts = 5;
  private readonly passwordResetCodeTtlMs = 10 * 60 * 1000;
  private readonly passwordResetCooldownMs = 60 * 1000;
  private readonly maxPasswordResetAttempts = 5;
  private readonly attemptLockMs = 15 * 60 * 1000;
  private readonly redis: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly supabase: SupabaseService,
    private readonly prisma: PrismaService,
    private readonly httpService: HttpService,
    private readonly actorOrchestration: ActorOrchestrationService,
    private readonly consentService: ConsentService,
    private readonly deletionService: DeletionService,
    private readonly dataExportService: DataExportService,
    private readonly auditLogging: AuditLoggingService,
  ) {
    const redisUrl = (this.configService.get<string>('UPSTASH_REDIS_REST_URL') || '').trim();
    const redisToken = (this.configService.get<string>('UPSTASH_REDIS_REST_TOKEN') || '').trim();
    if (!redisUrl || !redisToken) {
      throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required for auth verification flow');
    }
    this.redis = new Redis({ url: redisUrl, token: redisToken });
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private getVerificationSecret(): string {
    const secret = this.configService.get<string>('SUPABASE_JWT_SECRET');
    if (!secret) {
      throw new UnauthorizedException('Supabase JWT secret is not configured');
    }
    return secret;
  }

  private hashVerificationCode(email: string, code: string): string {
    return createHmac('sha256', this.getVerificationSecret())
      .update(`${this.normalizeEmail(email)}:${code}`)
      .digest('hex');
  }

  private hashPasswordResetCode(email: string, code: string): string {
    return createHmac('sha256', this.getVerificationSecret())
      .update(`reset:${this.normalizeEmail(email)}:${code}`)
      .digest('hex');
  }

  private getInternalServiceToken(): string {
    const token = (this.configService.get<string>('SYSTEM_API_KEY') || '').trim();
    if (!token) {
      throw new UnauthorizedException('SYSTEM_API_KEY is not configured');
    }
    return token;
  }

  private buildInternalServiceAuthHeader(): Record<string, string> {
    const token = this.getInternalServiceToken();
    // Cross-service auth: email/profile/etc. expect the raw SYSTEM_API_KEY in
    // the `x-system-api-key` header (see EmailInternalAuthService). We also
    // send the legacy `Authorization: Bearer` for any guard that still uses it.
    return {
      authorization: `Bearer ${token}`,
      'x-system-api-key': token,
      'x-service-token': token,
    };
  }

  private extractBearerToken(authorization?: string): string {
    const trimmed = String(authorization || '').trim();
    const match = /^Bearer\s+(.+)$/i.exec(trimmed);
    const token = match?.[1]?.trim();
    if (!token) {
      throw new UnauthorizedException('Invalid Authorization header');
    }
    return token;
  }

  private assertInternalAuthorization(authorization?: string) {
    const expected = this.configService.get<string>('SYSTEM_API_KEY');
    if (!expected) {
      throw new UnauthorizedException('Invalid internal authorization');
    }

    const token = this.extractBearerToken(authorization);

    const expectedBuffer = Buffer.from(expected);
    const providedBuffer = Buffer.from(token);

    if (
      expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      throw new UnauthorizedException('Invalid internal authorization');
    }
  }

  /**
   * Generar código de verificación de 6 dígitos
   * TTL: 10 minutos
   */
  private generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private getVerificationKey(email: string): string {
    return `auth:verification:${this.normalizeEmail(email)}`;
  }

  private getPasswordResetKey(email: string): string {
    return `auth:password-reset:${this.normalizeEmail(email)}`;
  }

  private async getStoredVerification(email: string): Promise<VerificationCodeRecord | null> {
    const normalizedEmail = this.normalizeEmail(email);
    try {
      const raw = await this.redis.get(this.getVerificationKey(normalizedEmail));
      if (!raw) return null;
      if (typeof raw === 'string') {
        return JSON.parse(raw) as VerificationCodeRecord;
      }
      if (typeof raw === 'object') {
        return raw as VerificationCodeRecord;
      }
      return null;
    } catch (err) {
      this.logger.error('[verify] Redis get failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Verification store unavailable');
    }
  }

  private async persistVerification(email: string, record: VerificationCodeRecord): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    const ttlSeconds = Math.max(Math.ceil((record.expiresAt - Date.now()) / 1000), 1);
    try {
      await this.redis.set(this.getVerificationKey(normalizedEmail), JSON.stringify(record), { ex: ttlSeconds });
    } catch (err) {
      this.logger.error('[verify] Redis set failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Verification store unavailable');
    }
  }

  private async deleteStoredVerification(email: string): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    try {
      await this.redis.del(this.getVerificationKey(normalizedEmail));
    } catch (err) {
      this.logger.error('[verify] Redis del failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Verification store unavailable');
    }
  }

  private async getStoredPasswordReset(email: string): Promise<PasswordResetCodeRecord | null> {
    const normalizedEmail = this.normalizeEmail(email);
    try {
      const raw = await this.redis.get(this.getPasswordResetKey(normalizedEmail));
      if (!raw) return null;
      if (typeof raw === 'string') {
        return JSON.parse(raw) as PasswordResetCodeRecord;
      }
      if (typeof raw === 'object') {
        return raw as PasswordResetCodeRecord;
      }
      return null;
    } catch (err) {
      this.logger.error('[password-reset] Redis get failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Password reset store unavailable');
    }
  }

  private async persistPasswordReset(email: string, record: PasswordResetCodeRecord): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    const ttlSeconds = Math.max(Math.ceil((record.expiresAt - Date.now()) / 1000), 1);
    try {
      await this.redis.set(this.getPasswordResetKey(normalizedEmail), JSON.stringify(record), { ex: ttlSeconds });
    } catch (err) {
      this.logger.error('[password-reset] Redis set failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Password reset store unavailable');
    }
  }

  private async deleteStoredPasswordReset(email: string): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    try {
      await this.redis.del(this.getPasswordResetKey(normalizedEmail));
    } catch (err) {
      this.logger.error('[password-reset] Redis del failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Password reset store unavailable');
    }
  }

  /**
   * Almacenar código con TTL
   * Tied a email específico
   * TTL 10 minutos = estándar industria
   */
  private async storeVerificationCode(email: string, code: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const existing = await this.getStoredVerification(normalizedEmail);
    const now = Date.now();
    if (existing && now - existing.lastSentAt < this.verificationCooldownMs) {
      throw new HttpException('Please wait before requesting another verification code', HttpStatus.TOO_MANY_REQUESTS);
    }

    const expiresAt = now + this.verificationCodeTtlMs;
    const record: VerificationCodeRecord = {
      codeHash: this.hashVerificationCode(normalizedEmail, code),
      email: normalizedEmail,
      createdAt: now,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
      lockedUntil: undefined,
    };

    await this.persistVerification(normalizedEmail, record);
    this.logger.debug('[verify] Code stored', {
      email: normalizedEmail,
      expiresAt: new Date(expiresAt).toISOString(),
      provider: 'redis',
    });
  }

  /**
   * Validar código
   * - Debe existir
   * - No debe estar expirado
   * - Debe coincidir con email
   */
  private async validateVerificationCode(code: string, email: string): Promise<boolean> {
    const normalizedEmail = this.normalizeEmail(email);
    const stored = await this.getStoredVerification(normalizedEmail);
    if (!stored) {
      this.logger.warn('[verify] Code not found', { email: normalizedEmail });
      return false;
    }

    const now = Date.now();
    if (stored.lockedUntil && stored.lockedUntil > now) {
      this.logger.warn('[verify] Code locked', {
        email: normalizedEmail,
        lockedUntil: new Date(stored.lockedUntil).toISOString(),
      });
      return false;
    }

    if (now > stored.expiresAt) {
      this.logger.warn('[verify] Code expired', {
        email: normalizedEmail,
        expiresAt: new Date(stored.expiresAt).toISOString(),
      });
      await this.deleteStoredVerification(normalizedEmail);
      return false;
    }

    const providedHash = this.hashVerificationCode(normalizedEmail, code);
    const storedBuffer = Buffer.from(stored.codeHash);
    const providedBuffer = Buffer.from(providedHash);

    const matches =
      storedBuffer.length === providedBuffer.length &&
      timingSafeEqual(storedBuffer, providedBuffer);

    if (!matches) {
      stored.attempts += 1;
      if (stored.attempts >= this.maxVerificationAttempts) {
        stored.lockedUntil = now + this.attemptLockMs;
      }
      await this.persistVerification(normalizedEmail, stored);
      this.logger.warn('[verify] Code mismatch', {
        email: normalizedEmail,
        attempts: stored.attempts,
        lockedUntil: stored.lockedUntil ? new Date(stored.lockedUntil).toISOString() : null,
      });
      return false;
    }

    return true;
  }

  private async storePasswordResetCode(email: string, code: string): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    const existing = await this.getStoredPasswordReset(normalizedEmail);
    const now = Date.now();
    if (existing && now - existing.lastSentAt < this.passwordResetCooldownMs) {
      throw new HttpException('Please wait before requesting another reset code', HttpStatus.TOO_MANY_REQUESTS);
    }

    const expiresAt = now + this.passwordResetCodeTtlMs;
    const record: PasswordResetCodeRecord = {
      codeHash: this.hashPasswordResetCode(normalizedEmail, code),
      email: normalizedEmail,
      createdAt: now,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
      lockedUntil: undefined,
    };

    await this.persistPasswordReset(normalizedEmail, record);
  }

  private async validatePasswordResetCode(code: string, email: string, consume = false): Promise<boolean> {
    const normalizedEmail = this.normalizeEmail(email);
    const stored = await this.getStoredPasswordReset(normalizedEmail);
    if (!stored) {
      this.logger.warn('[password-reset] Code not found', { email: normalizedEmail });
      return false;
    }

    const now = Date.now();
    if (stored.lockedUntil && stored.lockedUntil > now) {
      return false;
    }

    if (now > stored.expiresAt) {
      await this.deleteStoredPasswordReset(normalizedEmail);
      return false;
    }

    const providedHash = this.hashPasswordResetCode(normalizedEmail, code);
    const storedBuffer = Buffer.from(stored.codeHash);
    const providedBuffer = Buffer.from(providedHash);
    const matches =
      storedBuffer.length === providedBuffer.length &&
      timingSafeEqual(storedBuffer, providedBuffer);

    if (!matches) {
      stored.attempts += 1;
      if (stored.attempts >= this.maxPasswordResetAttempts) {
        stored.lockedUntil = now + this.attemptLockMs;
      }
      await this.persistPasswordReset(normalizedEmail, stored);
      return false;
    }

    if (consume) {
      await this.deleteStoredPasswordReset(normalizedEmail);
    }

    return true;
  }

  /**
   * Best-effort wake ping to /health on the email service. Render free-tier
   * containers may be hibernating; hitting /health (cheap endpoint) wakes
   * the dyno BEFORE we burn the full budget on the POST. Failures are
   * intentionally swallowed — the retry on the actual POST will handle
   * persistent unavailability.
   */
  private async wakeEmailService(): Promise<void> {
    try {
      const url = `${this.getEmailServiceUrl()}/health`;
      await this.httpService.get(url, { timeout: 30_000 }).toPromise();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[email-wake] /health ping failed: ${message} — proceeding with retried POST anyway`);
    }
  }

  /**
   * Cold-start tolerant POST to email-service.
   *
   * Strategy ("tolerate, not prevent"):
   *   1. Wake the dyno with /health (fast endpoint).
   *   2. POST the payload with `withColdStartRetry` (3 attempts, exponential
   *      backoff). Per-attempt timeout 60s — total worst case ~3min, more
   *      than enough for a Render free-tier wake (~30-90s).
   *   3. Log a detailed error if all attempts fail. Caller decides whether
   *      to throw or swallow (this method always throws on terminal failure).
   */
  private async postToEmailService(
    endpointPath: string,
    body: Record<string, unknown>,
    label: string,
  ): Promise<void> {
    await this.wakeEmailService();
    const url = `${this.getEmailServiceUrl()}${endpointPath}`;
    const headers = this.buildInternalServiceAuthHeader();

    await withColdStartRetry(
      async () => {
        await this.httpService.post(url, body, { timeout: 60_000, headers }).toPromise();
      },
      {
        attempts: 3,
        baseDelayMs: 2_000,
        maxDelayMs: 8_000,
        logger: this.logger,
        label: `email.${label}`,
      },
    );
  }

  /**
   * Enviar código por email
   * Llama al Email Service para enviar el código
   */
  private async sendVerificationCodeEmail(email: string, code: string): Promise<void> {
    try {
      await this.postToEmailService(
        '/api/email/send-verification-code',
        { email, code },
        'sendVerificationCode',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`[email] sendVerificationCode failed after retries: ${message}`);
      // Non-blocking: code is already persisted in Redis. User can resend.
    }
  }

  private async sendWelcomeEmailToNewUser(
    email: string,
    name: string,
    isPioneer: boolean,
    includeWhatsAppGroup = false,
  ): Promise<void> {
    try {
      const endpoint = isPioneer ? 'welcome-pioneer' : 'welcome';
      const body: Record<string, unknown> = isPioneer
        ? { email, name, includeWhatsAppGroup }
        : { email, name, actorType: 'Coleccionista' };
      await this.postToEmailService(`/api/email/${endpoint}`, body, `sendWelcome.${endpoint}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`[email] sendWelcome failed after retries: ${message}`);
    }
  }

  private async getPioneerWhatsAppConsent(email: string): Promise<boolean> {
    const pioneerDelegate = (this.prisma as unknown as {
      pioneerLead?: {
        findUnique: (args: {
          where: { email: string };
          select: { whatsappConsent: true };
        }) => Promise<{ whatsappConsent: boolean } | null>;
      };
    }).pioneerLead;

    if (!pioneerDelegate) {
      this.logger.warn('[verify] PioneerLead model not available in Prisma client; WhatsApp consent defaults to false');
      return false;
    }

    const lead = await pioneerDelegate.findUnique({
      where: { email },
      select: { whatsappConsent: true },
    });

    return lead?.whatsappConsent === true;
  }

  private async sendPasswordResetCodeEmail(email: string, code: string): Promise<void> {
    try {
      await this.postToEmailService(
        '/api/email/password-reset',
        {
          email,
          name: email.split('@')[0] || 'Collector',
          code,
          expiresIn: '10 minutos',
        },
        'sendPasswordReset',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`[email] sendPasswordReset failed after retries: ${message}`);
    }
  }

  private getEmailServiceUrl(): string {
    const raw = (this.configService.get<string>('EMAIL_SERVICE_URL') || '').trim();
    const fallback = 'http://localhost:3002';
    const value = raw || fallback;
    if (!/^https?:\/\//i.test(value)) {
      throw new Error('EMAIL_SERVICE_URL must be a valid http(s) URL');
    }
    return value.replace(/\/+$/, '');
  }

  async signUp(dto: IndividualSignUpDto) {
    const normalizedEmail = this.normalizeEmail(dto.email);
    const normalizedDisplayName = dto.displayName?.trim() || dto.fullName?.trim() || undefined;
    const betaFounder = Boolean((dto as IndividualSignUpDto & { betaFounder?: boolean }).betaFounder);
    const metadata = {
      role: 'INDIVIDUAL',
      username: dto.username,
      displayName: normalizedDisplayName,
      persona: dto.persona,
      betaFounder,
    };

    this.logger.debug('[signUp] Incoming payload', {
      email: normalizedEmail,
      username: dto.username,
      displayName: normalizedDisplayName,
      persona: dto.persona,
      betaFounder,
    });

    // [AUTH ONLY] Create user in Supabase
    // NO Actor creation here. NO profile provisioning.
    // These happen ONLY after email verification (cascada atómica).
    const { user } = await this.supabase.createUser(normalizedEmail, dto.password, metadata, false);

    // [AUTH ONLY] Generate & store verification code (blocking — must be in Redis before returning).
    const verificationCode = this.generateVerificationCode();
    await this.storeVerificationCode(normalizedEmail, verificationCode);

    // Fire-and-forget: email service may be on Render free tier and take up to 60s to cold-start.
    // We must NOT block the signup response on it — the code is already persisted in Redis.
    // If the email fails, the user can request a resend from the verification screen.
    fireAndForget(
      () => this.sendVerificationCodeEmail(normalizedEmail, verificationCode),
      this.logger,
      'signUp.sendVerificationCodeEmail',
    );

    // [PIONEER CRM] Persist marketing data for beta founders. Non-blocking:
    // a CRM write failure must not break the signup flow.
    if (betaFounder) {
      fireAndForget(
        () => this.upsertPioneerLead(normalizedEmail, dto),
        this.logger,
        'signUp.upsertPioneerLead',
      );
    }

    return {
      user,
      requiresVerification: true,
      email: normalizedEmail,
      message: 'User created. Verification code sent to email. Please verify your email to complete registration.',
    };
  }

  /**
   * Lightweight email-only pioneer lead capture — no account required.
   * Called from the web landing page "notify me" form.
   * Idempotent by email.
   */
  async capturePioneerLead(dto: {
    email: string;
    whatsappPhone?: string;
    whatsappConsent?: boolean;
    source?: string;
    locale?: string;
    countryCode?: string;
  }): Promise<{ captured: boolean }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return { captured: false };
    }
    await this.upsertPioneerLead(normalizedEmail, {
      email: normalizedEmail,
      password: '',
      acceptedTerms: false,
      whatsappPhone: dto.whatsappPhone,
      whatsappConsent: dto.whatsappConsent,
      source: dto.source ?? 'landing-notify',
      locale: dto.locale,
    } as any);
    return { captured: true };
  }

  /**
   * Upsert PioneerLead row capturing pre-launch marketing fields. Idempotent
   * by email so retries from the same address don't duplicate rows but do
   * refresh source/locale/whatsapp consent if user re-submits.
   */
  private async upsertPioneerLead(
    email: string,
    dto: IndividualSignUpDto & {
      leadSource?: string;
      source?: string;
      leadLocale?: string;
      locale?: string;
      whatsappPhone?: string;
      whatsappConsent?: boolean;
      whatsappOptIn?: boolean;
      acceptedTerms?: boolean;
      termsAccepted?: boolean;
    },
  ): Promise<void> {
    const phone = typeof dto.whatsappPhone === 'string' ? dto.whatsappPhone.trim() : undefined;
    const hasConsent = dto.whatsappConsent === true || dto.whatsappOptIn === true;
    const acceptedTerms = dto.acceptedTerms === true || dto.termsAccepted === true;
    const leadSource = dto.leadSource ?? dto.source ?? null;
    const leadLocale = dto.leadLocale ?? dto.locale ?? null;
    const data = {
      email,
      whatsappPhone: phone && hasConsent ? phone : null,
      whatsappConsent: hasConsent,
      acceptedTerms,
      source: leadSource,
      locale: leadLocale,
    };

    const pioneerDelegate = (this.prisma as unknown as {
      pioneerLead?: {
        upsert: (args: {
          where: { email: string };
          create: typeof data;
          update: Omit<typeof data, 'email'>;
        }) => Promise<unknown>;
      };
    }).pioneerLead;

    if (!pioneerDelegate) {
      this.logger.warn('[signUp] PioneerLead model not available in Prisma client; skipping CRM upsert');
      return;
    }

    const { email: _e, ...updateData } = data;
    await pioneerDelegate.upsert({
      where: { email },
      create: data,
      update: updateData,
    });
  }

  private async markPioneerLeadConverted(email: string, profileId: string | null | undefined): Promise<void> {
    if (!profileId) return;

    const pioneerDelegate = (this.prisma as unknown as {
      pioneerLead?: {
        updateMany: (args: {
          where: { email: string };
          data: { convertedAt: Date; convertedProfileId: string };
        }) => Promise<{ count: number }>;
      };
    }).pioneerLead;

    if (!pioneerDelegate) {
      this.logger.warn('[verify] PioneerLead model not available in Prisma client; skipping conversion mark');
      return;
    }

    await pioneerDelegate.updateMany({
      where: { email },
      data: {
        convertedAt: new Date(),
        convertedProfileId: profileId,
      },
    });
  }

  /**
   * Login: valida en Auth, luego busca contexto en Actor y ActorMembership
   * Devuelve ambos contextos: personal y organizacional (si aplica)
   */
  async signInWithContext(dto: SignInDto, ipAddress?: string, userAgent?: string) {
    const normalizedEmail = this.normalizeEmail(dto.email);
    // 1. Validar en Auth/Supabase
    const { data } = await this.supabase.signIn(normalizedEmail, dto.password);
    if (!data.session || !data.user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const authUserId = data.user.id;

    // 2. Buscar en Actor (INDIVIDUAL/ORGANIZATION)
    const actor = (await this.getPrimaryActorForAuthUserId(authUserId, {
      includeMemberships: false,
    })) as ActorContext | null;

    // 3. Buscar en ActorMembership (colaborador de empresa)
    const membership = (await this.prisma.actorMembership.findFirst({
      where: { actor: { authUserId: authUserId } },
      include: {
        actor: { include: { profile: true } },
        organizationActor: { include: { organization: true, profile: true } },
      },
    })) as MembershipContext | null;

    // 4. Construir contexto
    const context: {
      session: unknown;
      authUserId: string;
      actorId: string | null;
      personal: Record<string, unknown> | null;
      organization: Record<string, unknown> | null;
    } = {
      session: data.session,
      authUserId,
      actorId: null,
      personal: null,
      organization: null,
    };

    if (actor) {
      // Usuario individual o empresa propia
      context.personal = {
        actorId: actor.id,
        actorType: actor.actorType,
        role: actor.role, // ✅ Para redireccionamiento según rol
        profileId: actor.profileId,
        organizationId: actor.organizationId,
        status: actor.status,
        profile: actor.profile ?? null,
        organization: actor.organization ?? null,
      };
      // Si es empresa propia, también devolver como organizacional
      if (actor.actorType === 'ORGANIZATION') {
        context.organization = {
          actorId: actor.id,
          organizationId: actor.organizationId,
          profileId: actor.profileId,
          status: actor.status,
          organization: actor.organization ?? null,
        };
      }
    }

    if (membership) {
      // Usuario colaborador de empresa
      context.personal = context.personal || {
        actorId: membership.actor?.id,
        actorType: membership.actor?.actorType,
        profileId: membership.actor?.profileId,
        status: membership.actor?.status,
        profile: membership.actor?.profile ?? null,
      };
      context.organization = {
        actorId: membership.organizationActor?.id,
        organizationId: membership.organizationActor?.organizationId,
        profileId: membership.organizationActor?.profileId,
        status: membership.organizationActor?.status,
        organization: membership.organizationActor?.organization ?? null,
        role: membership.role,
        membershipId: membership.id,
      };
    }

    if (!context.personal && !context.organization) {
      throw new UnauthorizedException('No actor or membership context found for user');
    }

    context.actorId =
      String(
        (context.personal as Record<string, unknown> | null)?.actorId ||
        (context.organization as Record<string, unknown> | null)?.actorId ||
        '',
      ).trim() || null;

    // Fire-and-forget: stamp lastActiveAt so matching/discovery can sort by recency
    if (context.actorId) {
      const actorDelegate = this.prisma.actor as unknown as {
        updateMany?: (args: { where: { id: string }; data: { lastActiveAt: Date } }) => Promise<unknown>;
      };
      if (typeof actorDelegate.updateMany === 'function') {
        void actorDelegate
          .updateMany({ where: { id: context.actorId }, data: { lastActiveAt: new Date() } })
          .catch(() => null);
      }
    }

    return context;
  }

  /**
   * Obtener contexto (personal/organization) usando únicamente el authUserId.
   * Usado por el frontend (BFF) para hidratar sesión desde cookie HttpOnly.
   */
  async getContextForUser(authUserId: string) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const actor = (await this.getPrimaryActorForAuthUserId(authUserId, {
      includeMemberships: false,
    })) as ActorContext | null;

    const membership = (await this.prisma.actorMembership.findFirst({
      where: { actor: { authUserId } },
      include: {
        actor: { include: { profile: true } },
        organizationActor: { include: { organization: true, profile: true } },
      },
    })) as MembershipContext | null;

    const context: {
      authUserId: string;
      actorId: string | null;
      personal: Record<string, unknown> | null;
      organization: Record<string, unknown> | null;
    } = {
      authUserId,
      actorId: null,
      personal: null,
      organization: null,
    };

    if (actor) {
      context.personal = {
        actorId: actor.id,
        actorType: actor.actorType,
        role: actor.role,
        profileId: actor.profileId,
        organizationId: actor.organizationId,
        status: actor.status,
        profile: actor.profile ?? null,
        organization: actor.organization ?? null,
      };
      if (actor.actorType === 'ORGANIZATION') {
        context.organization = {
          actorId: actor.id,
          organizationId: actor.organizationId,
          profileId: actor.profileId,
          status: actor.status,
          organization: actor.organization ?? null,
        };
      }
    }

    if (membership) {
      context.personal = context.personal || {
        actorId: membership.actor?.id,
        actorType: membership.actor?.actorType,
        profileId: membership.actor?.profileId,
        status: membership.actor?.status,
        profile: membership.actor?.profile ?? null,
      };
      context.organization = {
        actorId: membership.organizationActor?.id,
        organizationId: membership.organizationActor?.organizationId,
        profileId: membership.organizationActor?.profileId,
        status: membership.organizationActor?.status,
        organization: membership.organizationActor?.organization ?? null,
        role: membership.role,
        membershipId: membership.id,
      };
    }

    if (!context.personal && !context.organization) {
      throw new UnauthorizedException('No actor or membership context found for user');
    }

    context.actorId =
      String(
        (context.personal as Record<string, unknown> | null)?.actorId ||
        (context.organization as Record<string, unknown> | null)?.actorId ||
        '',
      ).trim() || null;

    return context;
  }

  async refresh(refreshToken: string) {
    const data = await this.supabase.refreshSession(refreshToken);
    if (!data.session) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    return data;
  }

  async signOut(userId: string) {
    if (!userId) {
      throw new BadRequestException('userId is required to sign out');
    }
    return this.supabase.signOut(userId);
  }

  async deleteAccount(authUserId: string) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required to delete account');
    }

    const cleanup = await this.deleteLocalAccountData(authUserId);
    await this.supabase.deleteUser(authUserId);

    return {
      success: true,
      authUserId,
      ...cleanup,
    };
  }

  async deleteUserWithInternalAuthorization(authorization?: string, userId?: string) {
    this.assertInternalAuthorization(authorization);
    const normalizedUserId = String(userId || '').trim();
    if (!normalizedUserId) {
      throw new BadRequestException('userId is required');
    }
    return this.deleteAccount(normalizedUserId);
  }

  private async deleteLocalAccountData(authUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.actor.findFirst({
        where: { authUserId },
        select: { id: true, profileId: true },
      });

      const profileByAuth = await tx.profile.findUnique({
        where: { authUserId },
        select: { id: true },
      });

      const actorId = actor?.id ?? null;
      const profileId = actor?.profileId ?? profileByAuth?.id ?? null;

      // Preserve inventory/wiki/profile data. Only disable the actor linkage to auth.
      if (actorId) {
        await tx.actor.updateMany({
          where: { id: actorId },
          data: {
            authUserId: null,
            status: 'DISABLED',
          },
        });
      }

      return {
        actorId,
        profileId,
        preservedLocalData: true,
      };
    });
  }

  async getCurrentUser(authorization?: string) {
    const token = this.extractBearerToken(authorization);
    return this.supabase.getUser(token);
  }

  async sendVerification(email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    // Generate a new 6-digit code, store it and send via internal Email Service
    const verificationCode = this.generateVerificationCode();
    await this.storeVerificationCode(normalizedEmail, verificationCode);
    await this.sendVerificationCodeEmail(normalizedEmail, verificationCode);
    return { success: true, message: 'Verification code sent via internal email service' };
  }

  /**
   * Verificar email con código
   *
   * Flow:
   * 1. Validar código (existe, no expirado, email correcto)
   * 2. Marcar email_confirmed_at en Supabase
   * 3. Auto-login con nueva sesión
   * 4. Retornar contexto completo (personal, organization)
   *
   * Seguridad:
   * - Código vinculado a email específico
   * - TTL 10 minutos (estándar industria)
   * - Auto-login con token de sesión válido (no token verificación)
   */
  async verifyEmailWithCode(dto: VerifyEmailWithCodeDto, ipAddress?: string, userAgent?: string): Promise<VerificationResponseDto> {
    const normalizedEmail = this.normalizeEmail(dto.email);

    // 1. Validar código
    if (!await this.validateVerificationCode(dto.code, normalizedEmail)) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    // Limpiar código usado
    await this.deleteStoredVerification(normalizedEmail);

    // 2. Buscar usuario en Supabase
    const supabaseUser = await this.supabase.getUserByEmail(normalizedEmail);
    if (!supabaseUser) {
      throw new UnauthorizedException('User not found');
    }

    const userMetadata: Record<string, unknown> =
      supabaseUser.user_metadata && typeof supabaseUser.user_metadata === 'object'
        ? supabaseUser.user_metadata
        : {};
    const metadataDisplayName = typeof userMetadata['displayName'] === 'string' ? userMetadata['displayName'] : undefined;
    const metadataUsername = typeof userMetadata['username'] === 'string' ? userMetadata['username'] : undefined;
    const metadataBetaFounder =
      userMetadata['betaFounder'] === true ||
      String(userMetadata['betaFounder'] || '').toLowerCase() === 'true';

    // 3. Marcar email como confirmado en Supabase
    await this.supabase.confirmUserEmail(supabaseUser.id);

    // 4. 🔥 CASCADA ATÓMICA — Crear Actor + UserProfile + UserSettings + ProfileAchievement + ActorReputation
    // TODO en una transacción. Si algo falla, todo revienta (garantía ACID).
    const isBetaFounder = metadataBetaFounder;
    const cascade = await this.actorOrchestration.createIndividualActorCascade(
      supabaseUser.id,
      normalizedEmail,
      metadataDisplayName,
      metadataUsername,
    );

    // 5. Enviar email de bienvenida (Génesis o estándar) — fire-and-forget,
    // el flujo de verificación ya está completo y la sesión se otorga aunque
    // el email service esté dormido.
    const displayName = metadataDisplayName || normalizedEmail.split('@')[0] || 'Coleccionista';
    fireAndForget(
      async () => {
        const includeWhatsAppGroup = isBetaFounder
          ? await this.getPioneerWhatsAppConsent(normalizedEmail)
          : false;
        await this.sendWelcomeEmailToNewUser(normalizedEmail, displayName, isBetaFounder, includeWhatsAppGroup);
      },
      this.logger,
      'verifyEmailWithCode.sendWelcomeEmail',
    );

    // 6. Auto-login: obtener nueva sesión
    const signInResult = await this.supabase.signInAsAdmin(supabaseUser.id);
    if (!signInResult.session) {
      throw new BadRequestException('Failed to create session after verification');
    }

    this.logger.log('[verify] ✅ Account created and verified', {
      authUserId: supabaseUser.id.substring(0, 8) + '...',
      email: normalizedEmail,
      actorId: cascade.actor.id,
    });

    // 7. Re-hydrate context to avoid stale references
    const freshContext = await this.getContextForUser(supabaseUser.id);

    // Mark PioneerLead as converted after profile/actor creation so downstream
    // invitation jobs (WhatsApp / Google Play) can pick it up.
    try {
      const profileId =
        (freshContext.personal && typeof freshContext.personal === 'object'
          ? (freshContext.personal as { profileId?: string | null }).profileId
          : null) ??
        (cascade.actor.profileId ?? null);
      await this.markPioneerLeadConverted(normalizedEmail, profileId);
    } catch (err) {
      this.logger.warn(
        `[verify] PioneerLead conversion mark failed (non-blocking): ${(err as Error)?.message ?? err}`,
      );
    }

    return {
      success: true,
      message: 'Email verified successfully',
      session: signInResult.session,
      personal: freshContext.personal as any,
      organization: freshContext.organization as any,
      actorMemberships: (freshContext as any).actorMemberships ?? [],
    } as VerificationResponseDto;
  }

  private async getPrimaryActorForAuthUserId(
    authUserId: string,
    options?: { includeMemberships?: boolean },
  ): Promise<ActorQueryContext | null> {
    const actors = (await this.prisma.actor.findMany({
      where: { authUserId },
      include: {
        profile: true,
        organization: true,
        ...(options?.includeMemberships ? { memberships: true } : {}),
      },
      orderBy: [{ createdAt: 'asc' }],
      take: 10,
    })) as unknown as ActorQueryContext[];

    if (!actors.length) return null;

    if (actors.length > 1) {
      this.logger.warn('[auth-context] Multiple actors found for authUserId; selecting best candidate', {
        authUserId,
        count: actors.length,
        actorIds: actors.map((a) => a.id),
      });
    }

    const withProfile = actors.find((a) => !!a.profileId);
    if (withProfile) return withProfile;

    const active = actors.find((a) => a.status === 'ACTIVE');
    if (active) return active;

    return actors[0];
  }

  async requestPasswordReset(email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    // Respuesta neutra para evitar enumeración de usuarios
    const genericResponse = {
      success: true,
      message: 'If the account exists, a password reset code was sent',
    };

    const user = await this.supabase.getUserByEmail(normalizedEmail);
    if (!user) {
      return genericResponse;
    }

    const resetCode = this.generateVerificationCode();
    await this.storePasswordResetCode(normalizedEmail, resetCode);
    // Fire-and-forget: code is persisted in Redis; we don't block the response
    // on the email service which may be cold-starting.
    fireAndForget(
      () => this.sendPasswordResetCodeEmail(normalizedEmail, resetCode),
      this.logger,
      'requestPasswordReset.sendPasswordResetCodeEmail',
    );

    return genericResponse;
  }

  async verifyPasswordResetCode(email: string, code: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedCode = String(code || '').trim();
    const isValid = await this.validatePasswordResetCode(normalizedCode, normalizedEmail, false);
    if (!isValid) {
      throw new BadRequestException('Invalid or expired password reset code');
    }

    return { success: true, message: 'Password reset code verified' };
  }

  async resetPasswordWithCode(email: string, code: string, newPassword: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedCode = String(code || '').trim();
    const isValid = await this.validatePasswordResetCode(normalizedCode, normalizedEmail, true);
    if (!isValid) {
      throw new BadRequestException('Invalid or expired password reset code');
    }

    const supabaseUser = await this.supabase.getUserByEmail(normalizedEmail);
    if (!supabaseUser) {
      throw new UnauthorizedException('User not found');
    }

    await this.supabase.updatePassword(supabaseUser.id, newPassword);
    return { success: true, message: 'Password updated successfully' };
  }

  async resetPasswordWithInternalAuthorization(authorization: string | undefined, userId: string, newPassword: string) {
    this.assertInternalAuthorization(authorization);
    return this.supabase.updatePassword(userId, newPassword);
  }


  // ============================================
  // GDPR Compliance Methods
  // ============================================

  /**
   * Request personal data export (GDPR Art. 15)
   */
  async requestDataExport(authUserId: string, dto?: any) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    try {
      const result = await this.dataExportService.generateDataExport(
        authUserId,
        Boolean(dto?.includeAudit),
        Boolean(dto?.includeConsents),
      );

      await this.auditLogging.logAction({
        authUserId,
        action: 'gdpr_data_export_requested',
        entity: 'ComplianceEvent',
        entityId: authUserId,
        severity: 'MEDIUM',
        reason: 'User requested personal data export (GDPR Art. 15)',
        result: 'SUCCESS',
      });

      await emitAuthEvent('signin', {
        authUserId,
        source: 'system',
        successIndicator: true,
        dataClassification: 'internal',
        gdprCategories: ['all_personal_data'],
      });

      return {
        success: true,
        exportId: `gdpr-${authUserId}`,
        status: 'READY',
        requestedAt: result._metadata.requestedAt,
        completedAt: result._metadata.exportedAt,
        data: result,
      };
    } catch (error) {
      await this.auditLogging.logAction({
        authUserId,
        action: 'gdpr_data_export_requested',
        entity: 'ComplianceEvent',
        entityId: authUserId,
        severity: 'HIGH',
        reason: 'Error during data export request',
        result: 'FAILURE',
        errorCode: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      });
      throw error;
    }
  }

  /**
   * Get data export status
   */
  async getDataExportStatus(authUserId: string, exportId?: string) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const result = await this.dataExportService.generateDataExport(authUserId, true, true);
    return {
      exportId: exportId || `gdpr-${authUserId}`,
      status: 'READY',
      requestedAt: result._metadata.requestedAt,
      completedAt: result._metadata.exportedAt,
    };
  }

  /**
   * Request account deletion with 30-day grace period (GDPR Art. 17)
   */
  async requestAccountDeletion(authUserId: string, dto?: any) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    try {
      const result = await this.deletionService.initiateAccountDeletion(authUserId, dto?.reason);

      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_requested',
        entity: 'DeletionRequest',
        entityId: authUserId,
        severity: 'CRITICAL',
        reason: `User requested account deletion (GDPR Art. 17). Grace period: ${result.gracePeriodEnd}`,
        result: 'SUCCESS',
      });

      await emitAuthEvent('account_deleted', {
        authUserId,
        source: 'system',
        successIndicator: true,
        dataClassification: 'confidential',
      });

      return {
        success: true,
        requestId: authUserId,
        status: result.status,
        requestedAt: result.requestedAt,
        gracePeriodEnd: result.gracePeriodEnd,
        message: 'Account deletion scheduled. You have 30 days to cancel this request.',
      };
    } catch (error) {
      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_requested',
        entity: 'DeletionRequest',
        entityId: authUserId,
        severity: 'CRITICAL',
        reason: 'Error during deletion request',
        result: 'FAILURE',
        errorCode: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      });
      throw error;
    }
  }

  /**
   * Get deletion request status
   */
  async getDeletionRequestStatus(authUserId: string, requestId?: string) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const status = await this.deletionService.getDeletionStatus(authUserId);
    return {
      requestId: requestId || authUserId,
      ...(status || {
        status: 'COMPLETED',
        requestedAt: new Date(),
        canCancel: false,
      }),
    };
  }

  /**
   * Cancel pending deletion request (within grace period)
   */
  async cancelDeletionRequest(authUserId: string, requestId?: string, dto?: any) {
    if (!authUserId || !dto?.verificationCode) {
      throw new BadRequestException('authUserId and verificationCode are required');
    }

    try {
      await this.deletionService.cancelAccountDeletion(authUserId, dto.verificationCode);

      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_cancelled',
        entity: 'DeletionRequest',
        entityId: requestId || authUserId,
        severity: 'MEDIUM',
        reason: 'User cancelled pending deletion request',
        result: 'SUCCESS',
      });

      await emitAuthEvent('account_deleted', {
        authUserId,
        source: 'system',
        successIndicator: false,
        dataClassification: 'confidential',
      });

      return {
        success: true,
        message: 'Account deletion has been cancelled. Your account has been restored.',
      };
    } catch (error) {
      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_cancelled',
        entity: 'DeletionRequest',
        entityId: requestId || authUserId,
        severity: 'HIGH',
        reason: 'Error during deletion cancellation',
        result: 'FAILURE',
        errorCode: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      });
      throw error;
    }
  }

  /**
   * Get all consent records for user (GDPR Art. 7)
   */
  async getUserConsents(authUserId: string) {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const consents = await this.consentService.getConsents(authUserId);
    return {
      authUserId,
      consents: consents.map((c: any) => ({
        type: c.consentType,
        given: c.given,
        givenAt: c.givenAt,
        revokedAt: c.revokedAt,
        version: c.version,
      })),
    };
  }

  /**
   * Update consent for specific type
   */
  async updateConsent(authUserId: string, consentType?: string, dto?: any) {
    if (!authUserId || !consentType) {
      throw new BadRequestException('authUserId and consentType are required');
    }

    const normalizedType = String(consentType).toUpperCase().trim();
    if (!['TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'].includes(normalizedType)) {
      throw new BadRequestException('Invalid consent type');
    }

    await this.consentService.recordConsent(
      authUserId,
      normalizedType as any,
      Boolean(dto?.given),
    );

    await this.auditLogging.logAction({
      authUserId,
      action: dto?.given ? 'consent_given' : 'consent_revoked',
      entity: 'ConsentRecord',
      entityId: `${authUserId}:${normalizedType}`,
      severity: 'MEDIUM',
      reason: `User ${dto?.given ? 'gave' : 'revoked'} consent for ${normalizedType}`,
      result: 'SUCCESS',
    });

    await emitAuthEvent(dto?.given ? 'consent_given' : 'consent_revoked', {
      authUserId,
      source: 'system',
      successIndicator: true,
      dataClassification: 'internal',
      gdprCategories: ['consent_data'],
    });

    return {
      success: true,
      consent: {
        type: normalizedType,
        given: Boolean(dto?.given),
      },
    };
  }

}
