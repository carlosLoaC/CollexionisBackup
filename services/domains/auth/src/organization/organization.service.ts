import {
    CreateOrganizationAuthDto,
    CreateOrganizationUserDto,
    UpdateMembershipRoleDto,
    UpdateMembershipStatusDto,
    VerificationResponseDto,
    VerifyEmailWithCodeDto,
} from '@collexionis/lib/dtos';
import { HttpService } from '@nestjs/axios';
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorMembershipRole, ActorMembershipStatus, OrganizationType } from '@collexionis/lib/prisma-client';
import { fireAndForget, withColdStartRetry } from '@collexionis/lib/utils';
import { Redis } from '@upstash/redis';
import { createHmac, timingSafeEqual } from 'crypto';
import { ActorOrchestrationService } from '../actor/actor-orchestration.service';
import { PrismaService } from '../prisma.service';
import { SupabaseService } from '../supabase.service';
import { VerificationCodeRecord } from '../types/auth-verification.types';

@Injectable()
export class OrganizationService {
  private readonly logger = new Logger(OrganizationService.name);
  private readonly verificationCodeTtlMs = 10 * 60 * 1000;
  private readonly verificationCooldownMs = 60 * 1000;
  private readonly maxVerificationAttempts = 5;
  private readonly attemptLockMs = 15 * 60 * 1000;
  private readonly redis: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly supabase: SupabaseService,
    private readonly prisma: PrismaService,
    private readonly httpService: HttpService,
    private readonly actorOrchestration: ActorOrchestrationService,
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

  private getVerificationKey(email: string): string {
    return `auth:org:verification:${this.normalizeEmail(email)}`;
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
      this.logger.error('[org-verify] Redis get failed', {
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
      this.logger.error('[org-verify] Redis set failed', {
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
      this.logger.error('[org-verify] Redis del failed', {
        message: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableException('Verification store unavailable');
    }
  }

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
  }

  private async validateVerificationCode(code: string, email: string): Promise<boolean> {
    const normalizedEmail = this.normalizeEmail(email);
    const stored = await this.getStoredVerification(normalizedEmail);
    if (!stored) return false;

    const now = Date.now();
    if (stored.lockedUntil && stored.lockedUntil > now) {
      return false;
    }

    if (now > stored.expiresAt) {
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
      return false;
    }

    return true;
  }

  private async sendVerificationCodeEmail(email: string, code: string): Promise<void> {
    const emailServiceUrl = this.configService.get<string>('EMAIL_SERVICE_URL') || 'http://localhost:3002';
    const internalToken = (this.configService.get<string>('SYSTEM_API_KEY') || '').trim();
    if (!internalToken) {
      this.logger.error('[org-verify] SYSTEM_API_KEY is not configured');
      return;
    }
    const headers = {
      authorization: `Bearer ${internalToken}`,
      'x-system-api-key': internalToken,
      'x-service-token': internalToken,
    };

    // Wake-ping (best effort): hit /health to wake the Render free-tier dyno
    // before burning timeout budget on the actual POST.
    try {
      await this.httpService.get(`${emailServiceUrl}/health`, { timeout: 30_000 }).toPromise();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[org-email-wake] /health ping failed: ${message} — proceeding with retried POST`);
    }

    try {
      await withColdStartRetry(
        async () => {
          await this.httpService
            .post(
              `${emailServiceUrl}/api/email/send-verification-code`,
              { email, code },
              { timeout: 60_000, headers },
            )
            .toPromise();
        },
        {
          attempts: 3,
          baseDelayMs: 2_000,
          maxDelayMs: 8_000,
          logger: this.logger,
          label: 'org-email.sendVerificationCode',
        },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`[org-verify] sendVerificationCode failed after retries: ${message}`);
    }
  }

  private extractBearerToken(authorization?: string): string {
    const trimmed = String(authorization || '').trim();
    const match = /^Bearer\s+(.+)$/i.exec(trimmed);
    const token = match?.[1]?.trim();
    if (!token) {
      throw new ForbiddenException('Invalid internal authorization');
    }
    return token;
  }

  private assertInternalAuthorization(authorization?: string) {
    const expected = this.configService.get<string>('SYSTEM_API_KEY');
    if (!expected) {
      throw new ForbiddenException('Invalid internal authorization');
    }

    const token = this.extractBearerToken(authorization);

    const expectedBuffer = Buffer.from(expected);
    const providedBuffer = Buffer.from(token);

    if (
      expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      throw new ForbiddenException('Invalid internal authorization');
    }
  }

  async createOrganization(authorization: string | undefined, dto: CreateOrganizationAuthDto) {
    this.assertInternalAuthorization(authorization);

    this.logger.log('[org-create] Creating organization via cascade', {
      legalName: dto.legalName,
      organizationType: dto.organizationType,
    });

    // ✅ REFACTORED: Use atomic cascade service
    // ⚠️ OrganizationProfile + OrganizationSettings will be autonomously created by Profile service
    const result = await this.actorOrchestration.createOrganizationActorCascade(
      dto.legalName,
      dto.publicName,
      dto.organizationType as OrganizationType,
      dto.countryCode ?? 'US', // Default to US if not provided
      dto.ownerActorId,
      dto.website,
      dto.logoUrl,
    );

    this.logger.log('[org-create] ✅ Organization created successfully', {
      organizationId: result.actor.organizationId,
      actorId: result.actor.id,
    });

    return result;
  }

  async createOrganizationUser(authorization: string | undefined, dto: CreateOrganizationUserDto) {
    this.assertInternalAuthorization(authorization);

    this.logger.log('[org-user-create] Creating organization member', {
      email: dto.email,
      organizationId: dto.organizationId,
      role: dto.role,
    });

    // 1. Validate organization before creating external auth state.
    const organization = await this.prisma.organization.findUnique({
      where: { id: dto.organizationId },
      include: { actor: true },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (!organization.actor) {
      throw new NotFoundException('Organization actor not found');
    }

    // 2. Create Supabase user (AUTH responsibility only)
    const { user } = await this.supabase.createUser(
      dto.email,
      dto.password,
      {
        role: 'ORGANIZATION_MEMBER',
        organizationId: dto.organizationId,
        displayName: dto.displayName,
        orgRole: dto.role,
      },
      false,
    );

    this.logger.log('[org-user-create] ✅ Supabase user created', {
      userId: user.id.substring(0, 8) + '...',
      email: dto.email,
    });

    // 3. Create individual Actor via cascade (atomic)
    // ⚠️ UserProfile + UserSettings will be autonomously created by Profile service
    const actorResult = await this.actorOrchestration.createIndividualActorCascade(
      user.id,
      dto.email,
      dto.displayName,
    );

    this.logger.log('[org-user-create] ✅ Member Actor created', {
      actorId: actorResult.actor.id,
      authUserId: user.id.substring(0, 8) + '...',
    });

    // 4. Link member to organization via ActorMembership
    const membership = await this.prisma.actorMembership.create({
      data: {
        actorId: actorResult.actor.id,
        organizationActorId: organization.actor.id,
        role: dto.role as ActorMembershipRole,
      },
      include: {
        actor: {
          include: {
            profile: true,
          },
        },
      },
    });

    this.logger.log('[org-user-create] ✅ Member linked to organization', {
      membershipId: membership.id,
      organizationId: organization.id,
    });

    return { user, actor: actorResult.actor, membership };
  }

  async sendVerification(email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    await this.storeVerificationCode(normalizedEmail, verificationCode);
    // Fire-and-forget: email service may be cold-starting; the code is
    // already in Redis so the verification flow works as soon as it arrives.
    fireAndForget(
      () => this.sendVerificationCodeEmail(normalizedEmail, verificationCode),
      this.logger,
      'org.sendVerification',
    );
    return { success: true, message: 'Verification code sent via internal email service' };
  }

  async verifyEmailWithCode(dto: VerifyEmailWithCodeDto): Promise<VerificationResponseDto> {
    const normalizedEmail = this.normalizeEmail(dto.email);

    this.logger.log('[org-verify] Verifying email with code', { email: normalizedEmail });

    // 1. Validate verification code
    if (!await this.validateVerificationCode(dto.code, normalizedEmail)) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    await this.deleteStoredVerification(normalizedEmail);
    this.logger.log('[org-verify] ✅ Code validated', { email: normalizedEmail });

    // 2. Get Supabase user
    const supabaseUser = await this.supabase.getUserByEmail(normalizedEmail);
    if (!supabaseUser) {
      throw new UnauthorizedException('User not found');
    }

    // 3. Confirm email in Supabase
    await this.supabase.confirmUserEmail(supabaseUser.id);
    this.logger.log('[org-verify] ✅ Email confirmed', { email: normalizedEmail });

    // 4. Check if Actor exists, create if missing (matching Individual flow pattern)
    const existingActor = await this.prisma.actor.findFirst({
      where: { authUserId: supabaseUser.id },
    });

    if (!existingActor) {
      this.logger.log('[org-verify] Actor missing, creating via cascade', {
        authUserId: supabaseUser.id.substring(0, 8) + '...',
      });

      // ⚠️ UserProfile + UserSettings will be autonomously created by Profile service
      await this.actorOrchestration.createIndividualActorCascade(
        supabaseUser.id,
        normalizedEmail,
      );

      this.logger.log('[org-verify] ✅ Actor created', {
        authUserId: supabaseUser.id.substring(0, 8) + '...',
      });
    }

    // 5. Sign in as admin
    const signInResult = await this.supabase.signInAsAdmin(supabaseUser.id);
    if (!signInResult.session) {
      throw new BadRequestException('Failed to create session after verification');
    }

    // 6. Get user context
    const context = await this.getContextForUser(supabaseUser.id);

    return {
      success: true,
      message: 'Email verified successfully',
      session: signInResult.session,
      personal: context.personal as any,
      organization: context.organization as any,
      actorMemberships: (context as any).actorMemberships ?? [],
    } as VerificationResponseDto;
  }

  private async getContextForUser(authUserId: string) {
    const actor = await this.prisma.actor.findFirst({
      where: { authUserId },
      include: { profile: true, organization: true },
    });

    const membership = await this.prisma.actorMembership.findFirst({
      where: { actor: { authUserId } },
      include: {
        actor: { include: { profile: true } },
        organizationActor: { include: { organization: true, profile: true } },
      },
    });

    const memberships = await this.prisma.actorMembership.findMany({
      where: { actor: { authUserId } },
    });

    const context: any = {
      authUserId,
      personal: null,
      organization: null,
      actorMemberships: memberships ?? [],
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

    return context;
  }

  async updateMembershipRole(authorization: string | undefined, id: string, dto: UpdateMembershipRoleDto) {
    this.assertInternalAuthorization(authorization);

    const membership = await this.prisma.actorMembership.update({
      where: { id },
      data: { role: dto.role as ActorMembershipRole },
    });
    return membership;
  }

  async updateMembershipStatus(authorization: string | undefined, id: string, dto: UpdateMembershipStatusDto) {
    this.assertInternalAuthorization(authorization);

    const membership = await this.prisma.actorMembership.update({
      where: { id },
      data: { status: dto.status as ActorMembershipStatus },
    });
    return membership;
  }

  async getMembers(authorization: string | undefined, organizationId: string) {
    this.assertInternalAuthorization(authorization);

    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: { actor: true },
    });

    if (!organization?.actor) {
      throw new NotFoundException('Organization actor not found');
    }

    return this.prisma.actorMembership.findMany({
      where: { organizationActorId: organization.actor.id },
      include: {
        actor: {
          include: {
            profile: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}
