import { BadRequestException } from '@nestjs/common';
import { BreachNotificationService } from '../../src/admin/breach-notification.service';

describe('BreachNotificationService', () => {
  const prisma = {
    complianceEvent: {
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  } as any;

  const audit = {
    logAction: jest.fn(),
  } as any;

  let service: BreachNotificationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new BreachNotificationService(prisma, audit);
  });

  it('validates required breach fields', async () => {
    await expect(
      service.reportBreach({
        incidentType: '',
        affectedDataCategories: [],
        affectedUserCount: 1,
        description: 'x',
        detectedAt: new Date(),
        reportedToAuthority: false,
        dueDate: new Date(),
      }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates breach event and audit entry', async () => {
    prisma.complianceEvent.create.mockResolvedValueOnce({ id: 'evt-1' });

    await service.reportBreach({
      incidentType: 'DATA_EXFILTRATION',
      affectedDataCategories: ['email'],
      affectedUserCount: 42,
      description: 'incident',
      detectedAt: new Date('2026-04-10T00:00:00Z'),
      reportedToAuthority: false,
      dueDate: new Date(),
    }, 'admin-1', '127.0.0.1');

    expect(prisma.complianceEvent.create).toHaveBeenCalled();
    expect(audit.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'data_breach_reported', severity: 'CRITICAL' }),
    );
  });

  it('returns only due/overdue notifications', async () => {
    const now = Date.now();
    prisma.complianceEvent.findMany.mockResolvedValueOnce([
      {
        id: 'evt-soon',
        requestTimestamp: new Date(now - 1000),
        requestMetadata: { incidentType: 'a', affectedUserCount: 10, dueDate: new Date(now + 2 * 60 * 60 * 1000).toISOString() },
      },
      {
        id: 'evt-later',
        requestTimestamp: new Date(now - 1000),
        requestMetadata: { incidentType: 'b', affectedUserCount: 11, dueDate: new Date(now + 90 * 60 * 60 * 1000).toISOString() },
      },
    ]);

    const result = await service.getPendingNotifications();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('evt-soon');
  });

  it('validates and marks breach as reported', async () => {
    await expect(service.markAsReportedToAuthority('')).rejects.toThrow(BadRequestException);

    await service.markAsReportedToAuthority('evt-1');
    expect(prisma.complianceEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'evt-1' } }),
    );
    expect(audit.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'breach_reported_to_authority', severity: 'CRITICAL' }),
    );
  });
});
