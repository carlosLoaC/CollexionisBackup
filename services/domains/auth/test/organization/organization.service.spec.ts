import { BadRequestException, ForbiddenException, HttpException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { OrganizationService } from '../../src/organization/organization.service';

jest.mock('@upstash/redis', () => {
  class Redis {
    private static readonly store = new Map<string, string>();

    async get(key: string) {
      const value = Redis.store.get(key);
      return value ?? null;
    }

    async set(key: string, value: string) {
      Redis.store.set(key, value);
      return 'OK';
    }

    async del(key: string) {
      Redis.store.delete(key);
      return 1;
    }
  }

  return { Redis };
});

describe('OrganizationService', () => {
  const configService = {
    get: jest.fn(),
  };

  const supabase = {
    createUser: jest.fn(),
    getUserByEmail: jest.fn(),
    confirmUserEmail: jest.fn(),
    signInAsAdmin: jest.fn(),
  };

  const prisma = {
    $transaction: jest.fn(),
    organization: {
      findUnique: jest.fn(),
    },
    actor: {
      create: jest.fn(),
      findFirst: jest.fn(),
    },
    actorMembership: {
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const httpService = {
    post: jest.fn(),
  };

  const actorOrchestration = {
    createIndividualActorCascade: jest.fn(),
    createOrganizationActorCascade: jest.fn(),
  };

  let service: OrganizationService;

  beforeEach(() => {
    jest.clearAllMocks();
    configService.get.mockImplementation((key: string) => {
      if (key === 'SYSTEM_API_KEY') return 'system-key';
      if (key === 'SUPABASE_JWT_SECRET') return 'jwt-secret';
      if (key === 'EMAIL_SERVICE_URL') return 'http://localhost:3002';
      if (key === 'UPSTASH_REDIS_REST_URL') return 'https://example.upstash.io';
      if (key === 'UPSTASH_REDIS_REST_TOKEN') return 'test-upstash-token';
      return undefined;
    });
    service = new OrganizationService(
      configService as any,
      supabase as any,
      prisma as any,
      httpService as any,
      actorOrchestration as any,
    );
  });

  it('rejects invalid system keys', async () => {
    await expect(service.getMembers('Bearer wrong', 'org-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects malformed internal authorization header format', async () => {
    await expect(service.getMembers('system-key', 'org-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates organization via cascade orchestration', async () => {
    actorOrchestration.createOrganizationActorCascade.mockResolvedValue({
      actor: { id: 'actor-org', organizationId: 'org-1', actorType: 'ORGANIZATION', role: null, status: 'ACTIVE', authUserId: null },
    });

    const result = await service.createOrganization('Bearer system-key', {
      legalName: 'Legal',
      publicName: 'Public',
      organizationType: 'COMPANY',
      countryCode: 'CL',
      ownerActorId: 'owner-1',
    } as any);

    expect(actorOrchestration.createOrganizationActorCascade).toHaveBeenCalled();
    expect(result.actor.id).toBe('actor-org');
  });

  it('creates organization user and membership via cascade', async () => {
    prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', actor: { id: 'org-actor' } });
    supabase.createUser.mockResolvedValue({ user: { id: 'auth-u1' } });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'member-actor', actorType: 'INDIVIDUAL', role: 'COLLECTOR', status: 'ACTIVE', authUserId: 'auth-u1' },
    });
    prisma.actorMembership.create.mockResolvedValue({ id: 'membership-1' });

    const result = await service.createOrganizationUser('Bearer system-key', {
      organizationId: 'org-1',
      email: 'u@u.com',
      password: 'pass',
      role: 'MANAGER',
      profileId: 'profile-1',
      displayName: 'User',
    } as any);

    expect(result.user.id).toBe('auth-u1');
    expect(prisma.actorMembership.create).toHaveBeenCalled();
  });

  it('throws when organization not found', async () => {
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(service.createOrganizationUser('Bearer system-key', {
      organizationId: 'missing-org',
    } as any)).rejects.toBeInstanceOf(NotFoundException);

    expect(supabase.createUser).not.toHaveBeenCalled();
  });

  it('throws when organization actor is missing', async () => {
    prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', actor: null });

    await expect(
      service.createOrganizationUser('Bearer system-key', {
        organizationId: 'org-1',
        email: 'u@u.com',
        password: 'pass',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(supabase.createUser).not.toHaveBeenCalled();
  });

  it('updates role and status with valid system key', async () => {
    prisma.actorMembership.update.mockResolvedValue({ id: 'm-1', role: 'OWNER', status: 'ACTIVE' });

    await service.updateMembershipRole('Bearer system-key', 'm-1', { role: 'OWNER' } as any);
    await service.updateMembershipStatus('Bearer system-key', 'm-1', { status: 'ACTIVE' } as any);

    expect(prisma.actorMembership.update).toHaveBeenCalledTimes(2);
  });

  it('returns members and validates organization actor exists', async () => {
    prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', actor: { id: 'actor-org' } });
    prisma.actorMembership.findMany.mockResolvedValue([{ id: 'm-1' }]);

    const members = await service.getMembers('Bearer system-key', 'org-1');
    expect(members).toEqual([{ id: 'm-1' }]);

    prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', actor: null });
    await expect(service.getMembers('Bearer system-key', 'org-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('sends verification code and rejects cooldown resends', async () => {
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);

    await expect(service.sendVerification('  ORG@MAIL.COM ')).resolves.toEqual({
      success: true,
      message: 'Verification code sent via internal email service',
    });

    await expect(service.sendVerification('org@mail.com')).rejects.toBeInstanceOf(HttpException);
  });

  it('keeps verification flow resilient when SYSTEM_API_KEY is missing for email dispatch', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_JWT_SECRET') return 'jwt-secret';
      if (key === 'EMAIL_SERVICE_URL') return 'http://localhost:3002';
      if (key === 'UPSTASH_REDIS_REST_URL') return 'https://example.upstash.io';
      if (key === 'UPSTASH_REDIS_REST_TOKEN') return 'test-upstash-token';
      return undefined;
    });
    service = new OrganizationService(
      configService as any,
      supabase as any,
      prisma as any,
      httpService as any,
      actorOrchestration as any,
    );

    await expect(service.sendVerification('missing-system-token@mail.com')).resolves.toEqual(
      expect.objectContaining({ success: true }),
    );
  });

  it('verifies org email and builds context from actor + memberships', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.123456);
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('verify-org@mail.com');

    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-org-1' });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    prisma.actor.findFirst
      .mockResolvedValueOnce({ id: 'actor-org-1' })
      .mockResolvedValueOnce({
        id: 'actor-org-1',
        actorType: 'ORGANIZATION',
        role: 'ADMIN',
        profileId: 'p1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        profile: null,
        organization: { id: 'org-1' },
      });
    prisma.actorMembership.findFirst.mockResolvedValue({
      id: 'm1',
      role: 'MEMBER',
      actor: { id: 'a1', actorType: 'INDIVIDUAL', profileId: 'up1', status: 'ACTIVE', profile: null },
      organizationActor: {
        id: 'oa1',
        organizationId: 'org-1',
        profileId: 'op1',
        status: 'ACTIVE',
        organization: { id: 'org-1' },
        profile: null,
      },
    });
    prisma.actorMembership.findMany.mockResolvedValue([{ id: 'm1' }]);
    supabase.signInAsAdmin.mockResolvedValue({ session: { access_token: 'token' } });

    const response = await service.verifyEmailWithCode({ email: 'verify-org@mail.com', code: '211110' } as any);

    expect(response.success).toBe(true);
    expect(supabase.confirmUserEmail).toHaveBeenCalledWith('auth-org-1');
    expect(supabase.signInAsAdmin).toHaveBeenCalledWith('auth-org-1');
    randomSpy.mockRestore();
  });

  it('creates actor during verify when user has no actor yet', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.567891);
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('missing-actor-org@mail.com');

    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-org-2' });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    prisma.actor.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'actor-org-2',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: 'p2',
        organizationId: null,
        status: 'ACTIVE',
        profile: null,
        organization: null,
      });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'actor-org-2', authUserId: 'auth-org-2' },
    });
    prisma.actorMembership.findFirst.mockResolvedValue(null);
    prisma.actorMembership.findMany.mockResolvedValue([]);
    supabase.signInAsAdmin.mockResolvedValue({ session: { access_token: 'token2' } });

    const response = await service.verifyEmailWithCode({ email: 'missing-actor-org@mail.com', code: '611101' } as any);
    expect(response.success).toBe(true);
    expect(actorOrchestration.createIndividualActorCascade).toHaveBeenCalledWith('auth-org-2', 'missing-actor-org@mail.com');
    randomSpy.mockRestore();
  });

  it('rejects verification with invalid code, missing user, or missing session', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.222222);
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('verify-errors-org@mail.com');

    await expect(
      service.verifyEmailWithCode({ email: 'verify-errors-org@mail.com', code: '000000' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);

    supabase.getUserByEmail.mockResolvedValue(null);
    await expect(
      service.verifyEmailWithCode({ email: 'verify-errors-org@mail.com', code: '299999' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const secondEmail = 'verify-no-session-org@mail.com';
    await service.sendVerification(secondEmail);
    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-org-3' });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    prisma.actor.findFirst.mockResolvedValue({
      id: 'actor-org-3',
      actorType: 'INDIVIDUAL',
      role: 'COLLECTOR',
      profileId: null,
      organizationId: null,
      status: 'ACTIVE',
      profile: null,
      organization: null,
    });
    prisma.actorMembership.findFirst.mockResolvedValue(null);
    prisma.actorMembership.findMany.mockResolvedValue([]);
    supabase.signInAsAdmin.mockResolvedValue({ session: null });

    await expect(service.verifyEmailWithCode({ email: secondEmail, code: '299999' } as any)).rejects.toBeInstanceOf(BadRequestException);
    randomSpy.mockRestore();
  });

  it('rejects operations when system key config is missing', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_JWT_SECRET') return 'jwt-secret';
      if (key === 'UPSTASH_REDIS_REST_URL') return 'https://example.upstash.io';
      if (key === 'UPSTASH_REDIS_REST_TOKEN') return 'test-upstash-token';
      return undefined;
    });
    service = new OrganizationService(
      configService as any,
      supabase as any,
      prisma as any,
      httpService as any,
      actorOrchestration as any,
    );

    await expect(service.getMembers('system-key', 'org-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('raises service unavailable when redis verification store operations fail', async () => {
    const redis = (service as any).redis;

    jest.spyOn(redis, 'get').mockRejectedValueOnce(new Error('redis-get-down'));
    await expect((service as any).getStoredVerification('org-redis-get@mail.com')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    jest.spyOn(redis, 'set').mockRejectedValueOnce(new Error('redis-set-down'));
    await expect(
      (service as any).persistVerification('org-redis-set@mail.com', {
        codeHash: 'x',
        email: 'org-redis-set@mail.com',
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        attempts: 0,
        lastSentAt: Date.now(),
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    jest.spyOn(redis, 'del').mockRejectedValueOnce(new Error('redis-del-down'));
    await expect((service as any).deleteStoredVerification('org-redis-del@mail.com')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('supports object payloads in redis verification cache', async () => {
    const redis = (service as any).redis;
    jest.spyOn(redis, 'get').mockResolvedValueOnce({
      codeHash: 'x',
      email: 'object-cache@mail.com',
      createdAt: Date.now(),
      expiresAt: Date.now() + 60_000,
      attempts: 0,
      lastSentAt: Date.now(),
    });

    await expect((service as any).getStoredVerification('object-cache@mail.com')).resolves.toEqual(
      expect.objectContaining({ email: 'object-cache@mail.com' }),
    );
  });

  it('rejects context resolution when no actor and no membership are found', async () => {
    prisma.actor.findFirst.mockResolvedValue(null);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    await expect(service.getContextForUser('auth-no-context')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('locks verification code after repeated invalid attempts', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.333333);
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('locked-org@mail.com');

    for (let i = 0; i < 5; i++) {
      await expect(
        service.verifyEmailWithCode({ email: 'locked-org@mail.com', code: '000000' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    }

    await expect(
      service.verifyEmailWithCode({ email: 'locked-org@mail.com', code: '399999' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    randomSpy.mockRestore();
  });

  it('rejects verification when stored code is expired', async () => {
    const normalizeEmail = ((service as any).normalizeEmail as (email: string) => string).bind(service);
    const normalized = normalizeEmail('expired-org@mail.com');
    const hash = ((service as any).hashVerificationCode as (email: string, code: string) => string).bind(service);
    const persist = ((service as any).persistVerification as (email: string, record: any) => Promise<void>).bind(service);
    const now = Date.now();

    await persist(normalized, {
      codeHash: hash(normalized, '123456'),
      email: normalized,
      createdAt: now - 10000,
      expiresAt: now - 1000,
      attempts: 0,
      lastSentAt: now - 20000,
    });

    await expect(
      service.verifyEmailWithCode({ email: 'expired-org@mail.com', code: '123456' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
