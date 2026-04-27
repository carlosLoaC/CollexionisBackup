import { UnauthorizedException } from '@nestjs/common';
import { IndividualController } from '../../src/individual/individual.controller';

describe('IndividualController', () => {
  const service = {
    signUp: jest.fn(),
    signInWithContext: jest.fn(),
    refresh: jest.fn(),
    signOut: jest.fn(),
    getCurrentUser: jest.fn(),
    getContextForUser: jest.fn(),
    verifyEmailWithCode: jest.fn(),
    sendVerification: jest.fn(),
    requestPasswordReset: jest.fn(),
    verifyPasswordResetCode: jest.fn(),
    resetPasswordWithCode: jest.fn(),
    deleteAccount: jest.fn(),
    deleteUserWithInternalAuthorization: jest.fn(),
    requestDataExport: jest.fn(),
    getDataExportStatus: jest.fn(),
    requestAccountDeletion: jest.fn(),
    getDeletionRequestStatus: jest.fn(),
    cancelDeletionRequest: jest.fn(),
    getUserConsents: jest.fn(),
    updateConsent: jest.fn(),
    resetPasswordWithInternalAuthorization: jest.fn(),
  };

  const complianceAdminService = {
    validateInternalAuthorization: jest.fn(),
    getAdminComplianceOverview: jest.fn(),
    getAdminConsentStats: jest.fn(),
    getAdminUserConsents: jest.fn(),
    getAdminAuditLogs: jest.fn(),
    getAdminLoginAttempts: jest.fn(),
    getAdminLoginStats: jest.fn(),
    getAdminFraudAlerts: jest.fn(),
    getAdminDeletionRequests: jest.fn(),
    reportBreach: jest.fn(),
    getPendingBreachNotifications: jest.fn(),
    markBreachAsReported: jest.fn(),
  };

  let controller: IndividualController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new IndividualController(service as any, complianceAdminService as any);
  });

  it('delegates signup', async () => {
    const dto = { email: 'a@b.com', password: '123456', username: 'u1' } as any;
    service.signUp.mockResolvedValue({
      user: { id: 'auth-1' },
      requiresVerification: true,
      email: 'a@b.com',
      message: 'Verification required',
    });

    await expect(controller.signUp(dto)).resolves.toEqual({
      user: { id: 'auth-1' },
      requiresVerification: true,
      email: 'a@b.com',
      message: 'Verification required',
    });
    expect(service.signUp).toHaveBeenCalledWith(dto);
  });

  it('delegates signin with request metadata fallbacks', async () => {
    const dto = { email: 'a@b.com', password: 'Abcd1234!' } as any;
    service.signInWithContext.mockResolvedValue({
      session: {
        access_token: 'at',
        refresh_token: 'rt',
        token_type: 'bearer',
        expires_in: 3600,
      },
      authUserId: 'auth-1',
      actorId: null,
      personal: null,
      organization: null,
    });

    const reqWithIp = { ip: '1.2.3.4', headers: { 'user-agent': 'ua-1' } } as any;
    await expect(controller.signIn(dto, reqWithIp)).resolves.toEqual(expect.objectContaining({ authUserId: 'auth-1' }));
    expect(service.signInWithContext).toHaveBeenCalledWith(dto, '1.2.3.4', 'ua-1');

    const reqWithoutIp = { connection: { remoteAddress: '5.6.7.8' }, headers: {} } as any;
    await expect(controller.signIn(dto, reqWithoutIp)).resolves.toEqual(expect.objectContaining({ authUserId: 'auth-1' }));
    expect(service.signInWithContext).toHaveBeenCalledWith(dto, '5.6.7.8', '');
  });

  it('delegates refresh and me endpoints', async () => {
    service.refresh.mockResolvedValue({
      session: {
        access_token: 'new-at',
        refresh_token: 'new-rt',
        token_type: 'bearer',
        expires_in: 3600,
      },
    });
    service.getCurrentUser.mockResolvedValue({
      id: 'auth-1',
      email: 'a@b.com',
      email_confirmed_at: null,
    });

    await expect(controller.refresh({ refreshToken: 'old-rt' } as any)).resolves.toEqual(
      expect.objectContaining({ session: expect.objectContaining({ access_token: 'new-at' }) }),
    );
    expect(service.refresh).toHaveBeenCalledWith('old-rt');

    await expect(controller.me('Bearer at')).resolves.toEqual(expect.objectContaining({ id: 'auth-1' }));
    expect(service.getCurrentUser).toHaveBeenCalledWith('Bearer at');
  });

  it('enforces user id extraction in signout', async () => {
    await expect(controller.signOut(undefined, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('prefers authUserId then sub in signout', async () => {
    service.signOut.mockResolvedValue({ success: true });

    await expect(controller.signOut('auth-1', 'sub-1')).resolves.toEqual({ success: true });
    expect(service.signOut).toHaveBeenCalledWith('auth-1');

    await expect(controller.signOut(undefined, 'sub-2')).resolves.toEqual({ success: true });
    expect(service.signOut).toHaveBeenCalledWith('sub-2');
  });

  it('enforces user id extraction in context', async () => {
    expect(() => controller.context(undefined, undefined)).toThrow(UnauthorizedException);
  });

  it('prefers authUserId then sub in context', async () => {
    service.getContextForUser.mockResolvedValue({
      authUserId: 'auth-1',
      actorId: 'a1',
      personal: {
        actorId: 'a1',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: null,
        organizationId: null,
        status: 'ACTIVE',
      },
      organization: null,
    });

    await expect(controller.context('auth-1', 'sub-1')).resolves.toEqual({
      authUserId: 'auth-1',
      actorId: 'a1',
      personal: {
        actorId: 'a1',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: null,
        organizationId: null,
        status: 'ACTIVE',
      },
      organization: null,
    });
    expect(service.getContextForUser).toHaveBeenCalledWith('auth-1');

    await expect(controller.context(undefined, 'sub-2')).resolves.toEqual({
      authUserId: 'auth-1',
      actorId: 'a1',
      personal: {
        actorId: 'a1',
        actorType: 'INDIVIDUAL',
        role: 'COLLECTOR',
        profileId: null,
        organizationId: null,
        status: 'ACTIVE',
      },
      organization: null,
    });
    expect(service.getContextForUser).toHaveBeenCalledWith('sub-2');
  });

  it('requires system key on password reset and delegates', async () => {
    const dto = { userId: 'u1', newPassword: 'newPass123' } as any;
    service.resetPasswordWithInternalAuthorization.mockResolvedValue({ id: 'u1' });

    await expect(controller.resetPassword('Bearer sys-key', dto)).resolves.toEqual({ id: 'u1' });
    expect(service.resetPasswordWithInternalAuthorization).toHaveBeenCalledWith('Bearer sys-key', 'u1', 'newPass123');
  });

  it('delegates verification/resend/reset-request routes', async () => {
    service.verifyEmailWithCode.mockResolvedValue({
      success: true,
      message: 'Email verified',
      personal: null,
      organization: null,
    });
    service.sendVerification.mockResolvedValue({ success: true, message: 'Code sent' });
    service.requestPasswordReset.mockResolvedValue({ success: true, message: 'Reset requested' });

    const mockReq = { ip: '127.0.0.1', headers: { 'user-agent': 'test' } };
    await expect(controller.verifyEmail({ email: 'a@b.com', code: '111111' } as any, mockReq)).resolves.toEqual({
      success: true,
      message: 'Email verified',
      personal: null,
      organization: null,
    });
    await expect(controller.resendVerificationCode({ email: 'a@b.com' } as any)).resolves.toEqual({
      success: true,
      message: 'Code sent',
    });
    await expect(controller.requestPasswordReset({ email: 'a@b.com' } as any)).resolves.toEqual({
      success: true,
      message: 'Reset requested',
    });
  });

  it('handles password reset verify/confirm flows', async () => {
    service.verifyPasswordResetCode.mockResolvedValue({ success: true, message: 'verified' });
    service.resetPasswordWithCode.mockResolvedValue({ success: true, message: 'updated' });

    await expect(
      controller.verifyPasswordResetCode({ email: 'a@b.com', code: '123456' } as any),
    ).resolves.toEqual({ success: true, message: 'verified' });
    expect(service.verifyPasswordResetCode).toHaveBeenCalledWith('a@b.com', '123456');

    await expect(
      controller.resetPasswordWithCode({ email: 'a@b.com', code: '123456', newPassword: 'newpass' } as any),
    ).resolves.toEqual({ success: true, message: 'updated' });
    expect(service.resetPasswordWithCode).toHaveBeenCalledWith('a@b.com', '123456', 'newpass');
  });

  it('enforces auth identity in gdpr endpoints', async () => {
    await expect(controller.requestDataExport(undefined, undefined, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.getDataExportStatus(undefined, undefined, 'exp-1')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.requestDeletion(undefined, undefined, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.getDeletionStatus(undefined, undefined, 'req-1')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.cancelDeletion({ verificationCode: '123456' } as any, undefined, undefined, 'req-1')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.getConsents(undefined, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.updateConsent(undefined, undefined, 'TERMS', { given: true } as any)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.deleteAccount(undefined, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('delegates gdpr endpoints with authUserId precedence', async () => {
    service.requestDataExport.mockResolvedValue({ success: true, exportId: 'exp-1', status: 'READY' });
    service.getDataExportStatus.mockResolvedValue({ exportId: 'exp-1', status: 'READY' });
    service.requestAccountDeletion.mockResolvedValue({ success: true, requestId: 'req-1', status: 'PENDING' });
    service.getDeletionRequestStatus.mockResolvedValue({ requestId: 'req-1', status: 'PENDING', canCancel: true });
    service.cancelDeletionRequest.mockResolvedValue({ success: true, message: 'cancelled' });
    service.getUserConsents.mockResolvedValue({ authUserId: 'auth-1', consents: [] });
    service.updateConsent.mockResolvedValue({ success: true, consent: { type: 'TERMS', given: true } });
    service.deleteAccount.mockResolvedValue({ success: true, authUserId: 'auth-1' });
    service.deleteUserWithInternalAuthorization.mockResolvedValue({ success: true, authUserId: 'auth-2' });

    await expect(controller.requestDataExport({ includeAudit: true } as any, 'auth-1', 'sub-1')).resolves.toEqual(
      expect.objectContaining({ success: true, exportId: 'exp-1' }),
    );
    expect(service.requestDataExport).toHaveBeenCalledWith('auth-1', { includeAudit: true });

    await expect(controller.getDataExportStatus('auth-1', 'sub-1', 'exp-1')).resolves.toEqual(
      expect.objectContaining({ exportId: 'exp-1' }),
    );
    expect(service.getDataExportStatus).toHaveBeenCalledWith('auth-1', 'exp-1');

    await expect(controller.requestDeletion({ reason: 'privacy' } as any, 'auth-1', 'sub-1')).resolves.toEqual(
      expect.objectContaining({ success: true, requestId: 'req-1' }),
    );
    expect(service.requestAccountDeletion).toHaveBeenCalledWith('auth-1', { reason: 'privacy' });

    await expect(controller.getDeletionStatus('auth-1', 'sub-1', 'req-1')).resolves.toEqual(
      expect.objectContaining({ requestId: 'req-1' }),
    );
    expect(service.getDeletionRequestStatus).toHaveBeenCalledWith('auth-1', 'req-1');

    await expect(
      controller.cancelDeletion({ verificationCode: '123456' } as any, 'auth-1', 'sub-1', 'req-1'),
    ).resolves.toEqual({ success: true, message: 'cancelled' });
    expect(service.cancelDeletionRequest).toHaveBeenCalledWith('auth-1', 'req-1', { verificationCode: '123456' });

    await expect(controller.getConsents('auth-1', 'sub-1')).resolves.toEqual({ authUserId: 'auth-1', consents: [] });
    expect(service.getUserConsents).toHaveBeenCalledWith('auth-1');

    await expect(controller.updateConsent('auth-1', 'sub-1', 'TERMS', { given: true } as any)).resolves.toEqual(
      expect.objectContaining({ success: true }),
    );
    expect(service.updateConsent).toHaveBeenCalledWith('auth-1', 'TERMS', { given: true });

    await expect(controller.deleteAccount('auth-1', 'sub-1')).resolves.toEqual({ success: true, authUserId: 'auth-1' });
    expect(service.deleteAccount).toHaveBeenCalledWith('auth-1');

    await expect(controller.deleteUserBySystem('Bearer system-key', 'auth-2')).resolves.toEqual({ success: true, authUserId: 'auth-2' });
    expect(service.deleteUserWithInternalAuthorization).toHaveBeenCalledWith('Bearer system-key', 'auth-2');
  });

  it('delegates admin compliance endpoints through validated service', async () => {
    complianceAdminService.getAdminComplianceOverview.mockResolvedValue({
      lastAuditLogCount: 1,
      criticalAlerts: 0,
      pendingDeletions: 0,
      nonConsentedUsers: 0,
      failedLogins24h: 0,
      dataExportRequestsPending: 0,
    });
    complianceAdminService.getAdminConsentStats.mockResolvedValue({
      totalUsers: 1,
      fullyConsented: 1,
      partiallyConsented: 0,
      nonConsented: 0,
    });
    complianceAdminService.getAdminUserConsents.mockResolvedValue({ authUserId: 'auth-1', consents: [], auditTrail: [] });
    complianceAdminService.getAdminAuditLogs.mockResolvedValue({ total: 0, logs: [] });
    complianceAdminService.getAdminLoginAttempts.mockResolvedValue({ attempts: [] });
    complianceAdminService.getAdminLoginStats.mockResolvedValue({
      totalLoginAttempts: 0,
      failedAttempts: 0,
      successRate: 0,
      activeAlerts: 0,
      lockedAccounts: 0,
      bannedIPs: 0,
    });
    complianceAdminService.getAdminFraudAlerts.mockResolvedValue({ alerts: [] });
    complianceAdminService.getAdminDeletionRequests.mockResolvedValue({
      requests: [],
      stats: {
        totalRequests: 0,
        pending: 0,
        scheduled: 0,
        completed: 0,
        cancelled: 0,
      },
    });
    complianceAdminService.reportBreach.mockResolvedValue({
      success: true,
      eventId: 'evt-1',
      dueDate: '2026-01-01T00:00:00.000Z',
      message: 'Breach event registered',
    });
    complianceAdminService.getPendingBreachNotifications.mockResolvedValue({ count: 0, breaches: [] });
    complianceAdminService.markBreachAsReported.mockResolvedValue({
      success: true,
      eventId: 'evt-1',
      message: 'Breach marked as reported',
    });

    await expect(controller.getAdminComplianceOverview('Bearer sys')).resolves.toEqual(expect.objectContaining({ lastAuditLogCount: 1 }));
    await expect(controller.getAdminConsentStats('Bearer sys')).resolves.toEqual(expect.objectContaining({ totalUsers: 1 }));
    await expect(controller.getAdminUserConsents('Bearer sys', 'auth-1')).resolves.toEqual(expect.objectContaining({ authUserId: 'auth-1' }));
    await expect(controller.getAdminAuditLogs('Bearer sys', 'HIGH', 'login', '2026-01-01', '2026-01-02', '10')).resolves.toEqual(expect.objectContaining({ total: 0 }));
    await expect(controller.getAdminLoginAttempts('Bearer sys', '10')).resolves.toEqual(expect.objectContaining({ attempts: [] }));
    await expect(controller.getAdminLoginStats('Bearer sys')).resolves.toEqual(expect.objectContaining({ totalLoginAttempts: 0 }));
    await expect(controller.getAdminFraudAlerts('Bearer sys', '10')).resolves.toEqual(expect.objectContaining({ alerts: [] }));
    await expect(controller.getAdminDeletionRequests('Bearer sys')).resolves.toEqual(expect.objectContaining({ requests: [] }));
    await expect(
      controller.reportAdminBreach(
        'Bearer sys',
        {
          incidentType: 'LEAK',
          affectedDataCategories: ['EMAIL'],
          affectedUserCount: 1,
          description: 'test',
          detectedAt: '2026-01-01T00:00:00.000Z',
        },
        { ip: '127.0.0.1', connection: { remoteAddress: '127.0.0.1' } } as any,
      ),
    ).resolves.toEqual(expect.objectContaining({ success: true, eventId: 'evt-1' }));
    await expect(controller.getAdminPendingBreaches('Bearer sys')).resolves.toEqual(expect.objectContaining({ count: 0 }));
    await expect(controller.markAdminBreachReported('Bearer sys', 'evt-1')).resolves.toEqual(
      expect.objectContaining({ success: true, eventId: 'evt-1' }),
    );

    expect(complianceAdminService.validateInternalAuthorization).toHaveBeenCalledTimes(11);
  });
});
