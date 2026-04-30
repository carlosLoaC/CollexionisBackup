import { AuditLoggingService } from '../src/audit-logging.service';
import { sanitizeAuditLogEntry } from '@collexionis/lib/utils';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  sanitizeAuditLogEntry: jest.fn((entry: unknown) => entry),
}));

describe('AuditLoggingService', () => {
  const prisma = {
    auditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  } as any;

  let service: AuditLoggingService;

  beforeEach(() => {
    jest.clearAllMocks();
    (sanitizeAuditLogEntry as jest.Mock).mockImplementation((entry: unknown) => entry);
    service = new AuditLoggingService(prisma);
  });

  it('writes audit log entries and handles critical events', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await service.logAction({
      authUserId: 'auth-1',
      action: 'test_action',
      entity: 'Entity',
      entityId: '1',
      severity: 'CRITICAL',
      result: 'SUCCESS',
      reason: 'x',
    } as any);

    expect(prisma.auditLog.create).toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      '🚨 CRITICAL AUDIT EVENT:',
      expect.objectContaining({ action: 'test_action' }),
    );

    errorSpy.mockRestore();
  });

  it('swallows logging failures without throwing', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    prisma.auditLog.create.mockRejectedValueOnce(new Error('db down'));

    await expect(
      service.logAction({ action: 'x', entity: 'y', entityId: 'z', severity: 'LOW', result: 'SUCCESS' } as any),
    ).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledWith('Failed to log audit entry:', expect.any(Error), expect.any(Object));
    errorSpy.mockRestore();
  });

  it('returns user logs and critical events', async () => {
    prisma.auditLog.findMany
      .mockResolvedValueOnce([
        { action: 'a', entity: 'e', entityId: '1', result: 'SUCCESS', severity: 'LOW', reason: 'r', createdAt: new Date() },
      ])
      .mockResolvedValueOnce([{ id: 'c1', severity: 'CRITICAL' }]);

    const userLogs = await service.getAuditLogsForUser('auth-1', 10);
    expect(userLogs[0].action).toBe('a');

    const critical = await service.getCriticalEvents(new Date(Date.now() - 3600000));
    expect(critical).toHaveLength(1);
  });
});
