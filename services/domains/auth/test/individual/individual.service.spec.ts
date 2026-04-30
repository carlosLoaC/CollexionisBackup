import { BadRequestException, HttpException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { IndividualService } from '../../src/individual/individual.service';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  emitAuthEvent: jest.fn().mockResolvedValue(undefined),
}));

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

describe('IndividualService', () => {
  const supabase = {
    createUser: jest.fn(),
    signIn: jest.fn(),
    refreshSession: jest.fn(),
    signOut: jest.fn(),
    deleteUser: jest.fn(),
    getUser: jest.fn(),
    getUserByEmail: jest.fn(),
    confirmUserEmail: jest.fn(),
    signInAsAdmin: jest.fn(),
    sendPasswordReset: jest.fn(),
    updatePassword: jest.fn(),
  };

  const prisma = {
    $transaction: jest.fn(),
    actor: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    profile: {
      findUnique: jest.fn(),
    },
    actorMembership: {
      findFirst: jest.fn(),
    },
  };

  const httpService = {
    post: jest.fn(),
    get: jest.fn(),
  };

  const actorOrchestration = {
    createIndividualActorCascade: jest.fn(),
  };

  const consentService = {
    getConsents: jest.fn(),
    recordConsent: jest.fn(),
  };

  const deletionService = {
    initiateAccountDeletion: jest.fn(),
    getDeletionStatus: jest.fn(),
    cancelAccountDeletion: jest.fn(),
  };

  const dataExportService = {
    generateDataExport: jest.fn(),
  };

  const auditLogging = {
    logAction: jest.fn(),
  };

  const configService = {
    get: jest.fn(),
  };

  let service: IndividualService;

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for cold-start wake-ping (httpService.get on /health).
    // Tests that exercise email flows rely on the wake-ping resolving so the
    // subsequent POST runs without retry delay.
    httpService.get.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    configService.get.mockImplementation((key: string) => {
      if (key === 'SUPABASE_JWT_SECRET') return 'jwt-secret';
      if (key === 'SYSTEM_API_KEY') return 'system-key';
      if (key === 'EMAIL_SERVICE_URL') return 'http://localhost:3002';
      if (key === 'PROFILE_SERVICE_URL') return 'http://localhost:3001';
      if (key === 'PASSWORD_RESET_REDIRECT') return 'https://example.com/reset';
      if (key === 'UPSTASH_REDIS_REST_URL') return 'https://example.upstash.io';
      if (key === 'UPSTASH_REDIS_REST_TOKEN') return 'test-upstash-token';
      return undefined;
    });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'actor-cascade', authUserId: 'auth-cascade' },
    });
    prisma.actor.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(async (callback: any) =>
      callback({
        actor: {
          findFirst: prisma.actor.findFirst,
          updateMany: prisma.actor.updateMany,
        },
        profile: {
          findUnique: prisma.profile.findUnique,
        },
      }),
    );
    service = new IndividualService(
      configService as any,
      supabase as any,
      prisma as any,
      httpService as any,
      actorOrchestration as any,
      consentService as any,
      deletionService as any,
      dataExportService as any,
      auditLogging as any,
    );
  });

  it('normalizes email and does not create actor on signup before verification', async () => {
    supabase.createUser.mockResolvedValue({ user: { id: 'auth-1' } });
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);

    const result = await service.signUp({
      email: '  USER@Mail.COM ',
      password: 'pass1234',
      username: 'user1',
    } as any);

    expect(supabase.createUser).toHaveBeenCalledWith(
      'user@mail.com',
      'pass1234',
      expect.objectContaining({ role: 'INDIVIDUAL' }),
      false,
    );
    expect(result.email).toBe('user@mail.com');
    expect(prisma.actor.create).not.toHaveBeenCalled();
    expect(actorOrchestration.createIndividualActorCascade).not.toHaveBeenCalled();
  });

  it('blocks resend during cooldown', async () => {
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    const email = `cooldown-${Date.now()}@mail.com`;
    await service.sendVerification(email);
    await expect(service.sendVerification(email)).rejects.toBeInstanceOf(HttpException);
  });

  it('rejects verify with invalid code', async () => {
    await expect(service.verifyEmailWithCode({ email: 'u@u.com', code: '111111' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('verifies email and returns contextual payload', async () => {
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('123456');

    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-2', user_metadata: { username: 'u2' } });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    supabase.signInAsAdmin.mockResolvedValue({ session: { access_token: 'token' } });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'actor-2', authUserId: 'auth-2' },
    });
    prisma.actor.findMany.mockResolvedValue([
      {
      id: 'actor-2',
      actorType: 'INDIVIDUAL',
      role: 'COLLECTOR',
      profileId: 'p1',
      organizationId: null,
      status: 'ACTIVE',
      profile: null,
      organization: null,
      memberships: [],
      },
    ]);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    await service.sendVerification('verify-flow@mail.com');
    codeSpy.mockRestore();

    const response = await service.verifyEmailWithCode({
      email: 'verify-flow@mail.com',
      code: '123456',
    } as any);

    expect(response.success).toBe(true);
    expect(supabase.confirmUserEmail).toHaveBeenCalled();
    expect(actorOrchestration.createIndividualActorCascade).toHaveBeenCalledWith(
      'auth-2',
      'verify-flow@mail.com',
      undefined,
      'u2',
    );
    expect(supabase.signInAsAdmin).toHaveBeenCalledWith('auth-2');
  });

  it('throws if refresh token invalid', async () => {
    supabase.refreshSession.mockResolvedValue({ session: null });
    await expect(service.refresh('bad-token')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns refresh data when token is valid', async () => {
    supabase.refreshSession.mockResolvedValue({ session: { access_token: 'ok' } });
    await expect(service.refresh('good-token')).resolves.toEqual({ session: { access_token: 'ok' } });
  });

  it('throws when signout called without user id', async () => {
    await expect(service.signOut('')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('signs out with valid user id', async () => {
    supabase.signOut.mockResolvedValue({ success: true });

    await expect(service.signOut('auth-signout-1')).resolves.toEqual({ success: true });
    expect(supabase.signOut).toHaveBeenCalledWith('auth-signout-1');
  });

  it('requires proper bearer header for getCurrentUser', async () => {
    await expect(service.getCurrentUser(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.getCurrentUser('Bearer ')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns current user for valid bearer header', async () => {
    supabase.getUser.mockResolvedValue({ id: 'u1' });
    await expect(service.getCurrentUser('Bearer valid-token')).resolves.toEqual({ id: 'u1' });
    expect(supabase.getUser).toHaveBeenCalledWith('valid-token');
  });

  it('enforces internal authorization on resetPassword', async () => {
    await expect(service.resetPasswordWithInternalAuthorization('Bearer wrong-key', 'u1', 'new-pass')).rejects.toBeInstanceOf(UnauthorizedException);

    supabase.updatePassword.mockResolvedValue({ id: 'u1' });
    await expect(service.resetPasswordWithInternalAuthorization('Bearer system-key', 'u1', 'new-pass')).resolves.toEqual({ id: 'u1' });
  });

  it('passes normalized email and redirect on password reset request', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('123456');
    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-1' });
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);

    await service.requestPasswordReset('  USER@MAIL.COM ');

    // requestPasswordReset uses fireAndForget for the email send; flush the
    // microtask queue so the wake-ping + retried POST settle before assertions.
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((r) => setImmediate(r));

    expect(supabase.getUserByEmail).toHaveBeenCalledWith('user@mail.com');
    expect(httpService.post).toHaveBeenCalledWith(
      'http://localhost:3002/api/email/password-reset',
      expect.objectContaining({
        email: 'user@mail.com',
        name: 'user',
        code: '123456',
        expiresIn: '10 minutos',
      }),
      expect.any(Object),
    );
    codeSpy.mockRestore();
  });

  it('handles email send failures without breaking resend flow', async () => {
    const uniqueEmail = `send-fail-${Date.now()}@mail.com`;
    httpService.post.mockImplementationOnce(() => {
      throw new Error('email down');
    });

    await expect(service.sendVerification(uniqueEmail)).resolves.toEqual({
      success: true,
      message: 'Verification code sent via internal email service',
    });
  });

  it('builds context from membership when actor is missing', async () => {
    supabase.signIn.mockResolvedValue({ data: { session: { token: 's' }, user: { id: 'auth-1' } } });
    prisma.actor.findMany.mockResolvedValue([]);
    prisma.actorMembership.findFirst.mockResolvedValue({
      id: 'm1',
      role: 'MEMBER',
      actor: { id: 'a1', actorType: 'INDIVIDUAL', profileId: 'p1', status: 'ACTIVE', profile: null },
      organizationActor: { id: 'oa1', organizationId: 'org1', profileId: 'op1', status: 'ACTIVE', organization: null },
    });

    const context = await service.signInWithContext({ email: 'u@u.com', password: 'pass' } as any);
    expect(context.personal).toBeTruthy();
    expect(context.organization).toBeTruthy();
  });

  it('rejects signInWithContext when no actor nor membership exists', async () => {
    supabase.signIn.mockResolvedValue({ data: { session: { token: 's' }, user: { id: 'auth-1' } } });
    prisma.actor.findMany.mockResolvedValue([]);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    await expect(service.signInWithContext({ email: 'u@u.com', password: 'pass' } as any)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('selects first actor candidate when none have profile or active status', async () => {
    prisma.actor.findMany.mockResolvedValue([
      {
        id: 'actor-oldest',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: null,
        organizationId: null,
        status: 'DISABLED',
        profile: null,
        organization: null,
      },
      {
        id: 'actor-newer',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: null,
        organizationId: null,
        status: 'SUSPENDED',
        profile: null,
        organization: null,
      },
    ]);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    const context = await service.getContextForUser('auth-multi-1');
    expect(context.actorId).toBe('actor-oldest');
  });

  it('fails verification when user is not found in Supabase', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('654321');
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('missing-user@mail.com');
    codeSpy.mockRestore();

    supabase.getUserByEmail.mockResolvedValue(null);

    await expect(service.verifyEmailWithCode({ email: 'missing-user@mail.com', code: '654321' } as any)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('creates actor during verification when none exists yet', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('765432');
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('missing-actor@mail.com');
    codeSpy.mockRestore();

    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-9', user_metadata: {} });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    supabase.signInAsAdmin.mockResolvedValue({ session: { access_token: 'tok' } });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'actor-9', authUserId: 'auth-9' },
    });
    prisma.actor.findMany.mockResolvedValue([]);
    prisma.actorMembership.findFirst.mockResolvedValue({
      id: 'm9',
      role: 'MEMBER',
      actor: { id: 'actor-9', actorType: 'INDIVIDUAL', profileId: null, status: 'ACTIVE', profile: null },
      organizationActor: { id: 'org-9', organizationId: 'org-9', profileId: null, status: 'ACTIVE', organization: null, profile: null },
    });

    const response = await service.verifyEmailWithCode({ email: 'missing-actor@mail.com', code: '765432' } as any);

    expect(response.success).toBe(true);
    expect(actorOrchestration.createIndividualActorCascade).toHaveBeenCalledWith(
      'auth-9',
      'missing-actor@mail.com',
      undefined,
      undefined,
    );
  });

  it('fails verification when admin sign-in cannot create a session', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('333444');
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    await service.sendVerification('verify-no-session@mail.com');
    codeSpy.mockRestore();

    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-no-session', user_metadata: {} });
    supabase.confirmUserEmail.mockResolvedValue({ success: true });
    supabase.signInAsAdmin.mockResolvedValue({ session: null });
    actorOrchestration.createIndividualActorCascade.mockResolvedValue({
      actor: { id: 'actor-no-session', authUserId: 'auth-no-session' },
    });

    await expect(
      service.verifyEmailWithCode({ email: 'verify-no-session@mail.com', code: '333444' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects getContextForUser when authUserId is missing', async () => {
    await expect(service.getContextForUser('' as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns context from actor and includes organization when actorType is ORGANIZATION', async () => {
    prisma.actor.findMany.mockResolvedValue([
      {
        id: 'actor-org',
        actorType: 'ORGANIZATION',
        role: 'ADMIN',
        profileId: 'p1',
        organizationId: 'org1',
        status: 'ACTIVE',
        profile: null,
        organization: { id: 'org1' },
      },
    ]);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    const context = await service.getContextForUser('auth-1');
    expect(context.personal).toBeTruthy();
    expect(context.organization).toBeTruthy();
    expect((context.personal as any).role).toBe('ADMIN');
  });

  it('returns context from membership when actor is missing', async () => {
    prisma.actor.findMany.mockResolvedValue([]);
    prisma.actorMembership.findFirst.mockResolvedValue({
      id: 'm1',
      role: 'MEMBER',
      actor: { id: 'a1', actorType: 'INDIVIDUAL', profileId: 'p1', status: 'ACTIVE', profile: null },
      organizationActor: { id: 'oa1', organizationId: 'org1', profileId: 'op1', status: 'ACTIVE', organization: null, profile: null },
    });

    const context = await service.getContextForUser('auth-1');
    expect(context.personal).toBeTruthy();
    expect(context.organization).toBeTruthy();
  });

  it('rejects getContextForUser when no actor nor membership exists', async () => {
    prisma.actor.findMany.mockResolvedValue([]);
    prisma.actorMembership.findFirst.mockResolvedValue(null);

    await expect(service.getContextForUser('auth-1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('deletes local account linkage and calls supabase delete', async () => {
    prisma.actor.findFirst.mockResolvedValue({ id: 'actor-1', profileId: 'profile-1' });
    prisma.profile.findUnique.mockResolvedValue({ id: 'profile-1' });
    prisma.actor.updateMany.mockResolvedValue({ count: 1 });
    supabase.deleteUser.mockResolvedValue({ success: true });

    const result = await service.deleteAccount('auth-delete-1');

    expect(supabase.deleteUser).toHaveBeenCalledWith('auth-delete-1');
    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        authUserId: 'auth-delete-1',
        actorId: 'actor-1',
        profileId: 'profile-1',
        preservedLocalData: true,
      }),
    );
  });

  it('rejects deleteAccount when auth user id is missing', async () => {
    await expect(service.deleteAccount('')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deletes account through internal authorization flow', async () => {
    prisma.actor.findFirst.mockResolvedValue({ id: 'actor-2', profileId: null });
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.actor.updateMany.mockResolvedValue({ count: 1 });
    supabase.deleteUser.mockResolvedValue({ success: true });

    await expect(service.deleteUserWithInternalAuthorization('Bearer system-key', 'auth-system-1')).resolves.toEqual(
      expect.objectContaining({ success: true, authUserId: 'auth-system-1' }),
    );
  });

  it('rejects internal authorized delete when user id is missing', async () => {
    await expect(service.deleteUserWithInternalAuthorization('Bearer system-key', '')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects malformed internal authorization headers', async () => {
    await expect(service.deleteUserWithInternalAuthorization('system-key', 'auth-system-2')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      service.resetPasswordWithInternalAuthorization('system-key', 'auth-system-2', 'new-pass'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects internal authorization when SYSTEM_API_KEY is missing', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'UPSTASH_REDIS_REST_URL') return 'https://example.upstash.io';
      if (key === 'UPSTASH_REDIS_REST_TOKEN') return 'test-upstash-token';
      if (key === 'EMAIL_SERVICE_URL') return 'http://localhost:3002';
      if (key === 'PROFILE_SERVICE_URL') return 'http://localhost:3001';
      if (key === 'PASSWORD_RESET_REDIRECT') return 'https://example.com/reset';
      return undefined;
    });

    await expect(
      service.resetPasswordWithInternalAuthorization('Bearer anything', 'auth-system-3', 'new-pass'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('raises service unavailable when redis operations fail in verification stores', async () => {
    const redis = (service as any).redis;
    jest.spyOn(redis, 'get').mockRejectedValueOnce(new Error('redis get down'));
    await expect((service as any).getStoredVerification('redis-get@mail.com')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    jest.spyOn(redis, 'set').mockRejectedValueOnce(new Error('redis set down'));
    await expect(
      (service as any).persistVerification('redis-set@mail.com', {
        codeHash: 'x',
        email: 'redis-set@mail.com',
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        attempts: 0,
        lastSentAt: Date.now(),
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    jest.spyOn(redis, 'del').mockRejectedValueOnce(new Error('redis del down'));
    await expect((service as any).deleteStoredVerification('redis-del@mail.com')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('returns generic response when password reset user does not exist', async () => {
    supabase.getUserByEmail.mockResolvedValue(null);

    const result = await service.requestPasswordReset('missing@mail.com');
    expect(result).toEqual({
      success: true,
      message: 'If the account exists, a password reset code was sent',
    });
  });

  it('verifies and consumes password reset code on success', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('111222');
    supabase.getUserByEmail.mockResolvedValue({ id: 'auth-reset-1' });
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);
    supabase.updatePassword.mockResolvedValue({ id: 'auth-reset-1' });

    await service.requestPasswordReset('reset-ok@mail.com');
    await expect(service.verifyPasswordResetCode('reset-ok@mail.com', '111222')).resolves.toEqual({
      success: true,
      message: 'Password reset code verified',
    });
    await expect(service.resetPasswordWithCode('reset-ok@mail.com', '111222', 'new-pass-1')).resolves.toEqual({
      success: true,
      message: 'Password updated successfully',
    });

    expect(supabase.updatePassword).toHaveBeenCalledWith('auth-reset-1', 'new-pass-1');
    codeSpy.mockRestore();
  });

  it('fails reset-password-with-code when user no longer exists', async () => {
    const codeSpy = jest.spyOn(service as any, 'generateVerificationCode').mockReturnValue('222333');
    supabase.getUserByEmail.mockResolvedValueOnce({ id: 'auth-reset-2' });
    httpService.post.mockReturnValue({ toPromise: async () => ({ data: { ok: true } }) } as any);

    await service.requestPasswordReset('reset-missing-user@mail.com');
    supabase.getUserByEmail.mockResolvedValueOnce(null);

    await expect(
      service.resetPasswordWithCode('reset-missing-user@mail.com', '222333', 'new-pass-2'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    codeSpy.mockRestore();
  });

  it('rejects invalid password-reset codes for verify and confirm', async () => {
    await expect(service.verifyPasswordResetCode('missing-reset@mail.com', '000000')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.resetPasswordWithCode('missing-reset@mail.com', '000000', 'new-pass-3'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requests export and returns status metadata', async () => {
    dataExportService.generateDataExport.mockResolvedValue({
      _metadata: {
        requestedAt: new Date('2026-01-01T00:00:00.000Z'),
        exportedAt: new Date('2026-01-01T00:02:00.000Z'),
      },
      profile: { id: 'profile-1' },
    });
    auditLogging.logAction.mockResolvedValue(undefined);

    const response = await service.requestDataExport('auth-gdpr-1', {
      includeAudit: true,
      includeConsents: true,
    });

    expect(response.success).toBe(true);
    expect(response.status).toBe('READY');
    expect(dataExportService.generateDataExport).toHaveBeenCalledWith('auth-gdpr-1', true, true);
    expect(auditLogging.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'gdpr_data_export_requested', result: 'SUCCESS' }),
    );
  });

  it('logs and rethrows when export generation fails', async () => {
    dataExportService.generateDataExport.mockRejectedValue(new Error('export failed'));
    auditLogging.logAction.mockResolvedValue(undefined);

    await expect(service.requestDataExport('auth-gdpr-2')).rejects.toThrow('export failed');
    expect(auditLogging.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'gdpr_data_export_requested', result: 'FAILURE' }),
    );
  });

  it('schedules deletion and supports status/cancel flow', async () => {
    deletionService.initiateAccountDeletion.mockResolvedValue({
      status: 'PENDING',
      requestedAt: new Date('2026-01-02T00:00:00.000Z'),
      gracePeriodEnd: new Date('2026-02-01T00:00:00.000Z'),
    });
    deletionService.getDeletionStatus.mockResolvedValue({
      status: 'PENDING',
      requestedAt: new Date('2026-01-02T00:00:00.000Z'),
      canCancel: true,
    });
    deletionService.cancelAccountDeletion.mockResolvedValue({ success: true });
    auditLogging.logAction.mockResolvedValue(undefined);

    const request = await service.requestAccountDeletion('auth-del-1', { reason: 'privacy' });
    expect(request.success).toBe(true);
    expect(request.status).toBe('PENDING');

    const status = await service.getDeletionRequestStatus('auth-del-1', 'req-1');
    expect(status).toEqual(expect.objectContaining({ requestId: 'req-1', status: 'PENDING', canCancel: true }));

    const cancel = await service.cancelDeletionRequest('auth-del-1', 'req-1', { verificationCode: '123456' });
    expect(cancel).toEqual({
      success: true,
      message: 'Account deletion has been cancelled. Your account has been restored.',
    });
  });

  it('returns fallback completed status when no deletion request exists', async () => {
    deletionService.getDeletionStatus.mockResolvedValue(null);

    const status = await service.getDeletionRequestStatus('auth-del-2');
    expect(status).toEqual(
      expect.objectContaining({
        requestId: 'auth-del-2',
        status: 'COMPLETED',
        canCancel: false,
      }),
    );
  });

  it('rejects cancel deletion without verification code', async () => {
    await expect(service.cancelDeletionRequest('auth-del-3', 'req-3', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns mapped consents and updates consent values', async () => {
    consentService.getConsents.mockResolvedValue([
      {
        consentType: 'TERMS',
        given: true,
        givenAt: new Date('2026-01-03T00:00:00.000Z'),
        revokedAt: null,
        version: 'v1',
      },
    ]);
    consentService.recordConsent.mockResolvedValue({ success: true });
    auditLogging.logAction.mockResolvedValue(undefined);

    const consents = await service.getUserConsents('auth-consent-1');
    expect(consents.authUserId).toBe('auth-consent-1');
    expect(consents.consents).toHaveLength(1);

    const update = await service.updateConsent('auth-consent-1', 'marketing', { given: true });
    expect(update).toEqual({ success: true, consent: { type: 'MARKETING', given: true } });
    expect(consentService.recordConsent).toHaveBeenCalledWith('auth-consent-1', 'MARKETING', true);
  });

  it('rejects invalid consent updates', async () => {
    await expect(service.updateConsent('', 'TERMS', { given: true })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateConsent('auth-consent-2', 'INVALID', { given: true })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('logs and rethrows when deletion cancellation fails', async () => {
    deletionService.cancelAccountDeletion.mockRejectedValue(new Error('cannot cancel'));
    auditLogging.logAction.mockResolvedValue(undefined);

    await expect(
      service.cancelDeletionRequest('auth-del-4', 'req-4', { verificationCode: '000111' }),
    ).rejects.toThrow('cannot cancel');

    expect(auditLogging.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'account_deletion_cancelled', result: 'FAILURE' }),
    );
  });

  it('validates auth user id in export/deletion/consent read methods', async () => {
    await expect(service.requestDataExport('' as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.getDataExportStatus('' as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.requestAccountDeletion('' as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.getDeletionRequestStatus('' as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.getUserConsents('' as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns export status from generated export metadata', async () => {
    dataExportService.generateDataExport.mockResolvedValue({
      _metadata: {
        requestedAt: new Date('2026-02-01T00:00:00.000Z'),
        exportedAt: new Date('2026-02-01T00:01:00.000Z'),
      },
    });

    const result = await service.getDataExportStatus('auth-export-1', 'exp-123');

    expect(result).toEqual(
      expect.objectContaining({
        exportId: 'exp-123',
        status: 'READY',
      }),
    );
  });

  it('logs and rethrows when account deletion request fails', async () => {
    deletionService.initiateAccountDeletion.mockRejectedValue(new Error('delete failed'));
    auditLogging.logAction.mockResolvedValue(undefined);

    await expect(service.requestAccountDeletion('auth-del-5', { reason: 'privacy' })).rejects.toThrow('delete failed');
    expect(auditLogging.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'account_deletion_requested', result: 'FAILURE' }),
    );
  });

  it('updates consent with revoke flow', async () => {
    consentService.recordConsent.mockResolvedValue({ success: true });
    auditLogging.logAction.mockResolvedValue(undefined);

    const result = await service.updateConsent('auth-consent-3', 'privacy', { given: false });

    expect(result).toEqual({ success: true, consent: { type: 'PRIVACY', given: false } });
    expect(consentService.recordConsent).toHaveBeenCalledWith('auth-consent-3', 'PRIVACY', false);
    expect(auditLogging.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'consent_revoked', result: 'SUCCESS' }),
    );
  });
});
