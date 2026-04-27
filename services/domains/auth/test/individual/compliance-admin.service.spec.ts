import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ComplianceAdminService } from '../../src/individual/compliance-admin.service';

describe('ComplianceAdminService', () => {
  const config = {
    get: jest.fn((key: string) => (key === 'SYSTEM_API_KEY' ? 'sys-key' : undefined)),
  } as any;

  const prisma = {
    auditLog: { count: jest.fn(), findMany: jest.fn() },
    accountDeletionRequest: { count: jest.fn(), findMany: jest.fn() },
    loginAttempt: { count: jest.fn(), findMany: jest.fn() },
    complianceEvent: { count: jest.fn() },
    actor: { count: jest.fn() },
    userConsent: { findMany: jest.fn() },
  } as any;

  const breachNotificationService = {
    reportBreach: jest.fn(),
    getPendingNotifications: jest.fn(),
    markAsReportedToAuthority: jest.fn(),
  } as any;

  let service: ComplianceAdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    config.get.mockImplementation((key: string) => (key === 'SYSTEM_API_KEY' ? 'sys-key' : undefined));
    service = new ComplianceAdminService(config, prisma, breachNotificationService);
  });

  it('validates internal authorization securely', () => {
    expect(() => service.validateInternalAuthorization()).toThrow(UnauthorizedException);
    expect(() => service.validateInternalAuthorization('bad')).toThrow(UnauthorizedException);
    expect(() => service.validateInternalAuthorization('Bearer wrong')).toThrow(UnauthorizedException);
    expect(() => service.validateInternalAuthorization('Bearer sys-key')).not.toThrow();
  });

  it('computes consent stats and overview', async () => {
    prisma.actor.count.mockResolvedValueOnce(3);
    prisma.userConsent.findMany.mockResolvedValueOnce([
      { authUserId: 'u1', consentType: 'TERMS', given: true },
      { authUserId: 'u1', consentType: 'PRIVACY', given: true },
      { authUserId: 'u1', consentType: 'MARKETING', given: true },
      { authUserId: 'u1', consentType: 'COOKIES', given: true },
      { authUserId: 'u2', consentType: 'TERMS', given: true },
    ]);

    const stats = await service.getAdminConsentStats();
    expect(stats).toEqual({ totalUsers: 3, fullyConsented: 1, partiallyConsented: 1, nonConsented: 1 });

    jest.spyOn(service, 'getAdminConsentStats').mockResolvedValueOnce(stats);
    prisma.auditLog.count.mockResolvedValueOnce(9).mockResolvedValueOnce(2);
    prisma.accountDeletionRequest.count.mockResolvedValueOnce(1);
    prisma.loginAttempt.count.mockResolvedValueOnce(5);
    prisma.complianceEvent.count.mockResolvedValueOnce(4);

    const overview = await service.getAdminComplianceOverview();
    expect(overview.criticalAlerts).toBe(2);
  });

  it('returns user consents, logs, login stats/attempts, fraud alerts and deletions', async () => {
    await expect(service.getAdminUserConsents('')).rejects.toThrow(BadRequestException);

    prisma.userConsent.findMany.mockResolvedValueOnce([
      { id: 'c1', authUserId: 'u1', consentType: 'TERMS', given: true, givenAt: new Date(), revokedAt: null, version: '1.0', ipHash: null, userAgent: null, consentAudits: [{ id: 'a1', action: 'GIVEN', timestamp: new Date(), ipHash: null, metadata: {} }] },
    ]);
    const consents = await service.getAdminUserConsents('u1');
    expect(consents.consents).toHaveLength(1);

    prisma.auditLog.findMany.mockResolvedValueOnce([{ id: 'l1', createdAt: new Date(), authUserId: 'u1', action: 'x', entity: 'y', severity: 'HIGH', ipHash: null, reason: 'r', result: 'FAILURE', errorCode: null, metadata: {} }]);
    prisma.auditLog.count.mockResolvedValueOnce(1);
    const logs = await service.getAdminAuditLogs({ severity: 'high', action: 'login', limit: '10' });
    expect(logs.total).toBe(1);

    prisma.loginAttempt.findMany.mockResolvedValueOnce([{ id: 'la1', authUserId: 'u1', email: 'u@mail.com', ipHash: 'hash', success: false, failureReason: 'bad', attemptedAt: new Date() }]);
    const attempts = await service.getAdminLoginAttempts('5');
    expect(attempts.attempts).toHaveLength(1);

    prisma.loginAttempt.count.mockResolvedValueOnce(10).mockResolvedValueOnce(4);
    const loginStats = await service.getAdminLoginStats();
    expect(loginStats.successRate).toBe(60);

    prisma.auditLog.findMany.mockResolvedValueOnce([{ id: 'f1', action: 'attack', severity: 'CRITICAL', reason: 'breach', ipHash: 'abcdef1234', authUserId: 'u1', createdAt: new Date(), metadata: { email: 'u@mail.com' } }]);
    const fraud = await service.getAdminFraudAlerts('10');
    expect(fraud.alerts[0].type).toBe('BREACH_DETECTED');

    prisma.accountDeletionRequest.findMany.mockResolvedValueOnce([{ id: 'd1', authUserId: 'u1', actorId: null, requestedAt: new Date(), status: 'PENDING', gracePeriodEnd: new Date(Date.now() + 86400000), deletedAt: null, deletionReason: null, cancelUntil: new Date(Date.now() + 86400000) }]);
    prisma.accountDeletionRequest.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    const deletions = await service.getAdminDeletionRequests();
    expect(deletions.requests).toHaveLength(1);
  });

  it('delegates breach report, pending notifications and mark as reported', async () => {
    breachNotificationService.reportBreach.mockResolvedValueOnce({
      eventId: 'evt-1',
      dueDate: '2026-01-01T00:00:00.000Z',
    });
    const report = await service.reportBreach(
      {
        incidentType: 'LEAK',
        affectedDataCategories: ['EMAIL'],
        affectedUserCount: 1,
        description: 'desc',
        detectedAt: '2026-01-01T00:00:00.000Z',
      },
      '127.0.0.1',
    );
    expect(report).toEqual(
      expect.objectContaining({ success: true, eventId: 'evt-1', message: 'Breach event registered' }),
    );

    breachNotificationService.getPendingNotifications.mockResolvedValueOnce([{ id: 'evt-1' }]);
    const pending = await service.getPendingBreachNotifications();
    expect(pending).toEqual({ count: 1, breaches: [{ id: 'evt-1' }] });

    const marked = await service.markBreachAsReported('evt-1');
    expect(marked).toEqual({ success: true, eventId: 'evt-1', message: 'Breach marked as reported' });
    expect(breachNotificationService.markAsReportedToAuthority).toHaveBeenCalledWith('evt-1');
  });

  it('rejects breach report with invalid detectedAt', async () => {
    await expect(
      service.reportBreach(
        {
          incidentType: 'LEAK',
          affectedDataCategories: ['EMAIL'],
          affectedUserCount: 1,
          description: 'desc',
          detectedAt: 'not-a-date',
        },
        '127.0.0.1',
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
