import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConsentService } from '../../src/individual/consent.service';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  emitAuthEvent: jest.fn().mockResolvedValue(undefined),
  sanitizeAuditLogEntry: jest.fn((x: unknown) => x),
}));

describe('ConsentService', () => {
  const prisma = {
    userConsent: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
    },
    consentAudit: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  } as any;

  const audit = { logAction: jest.fn() } as any;

  let service: ConsentService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ConsentService(prisma, audit);
  });

  it('validates consent input', async () => {
    await expect(service.recordConsent('', 'TERMS', true)).rejects.toThrow(BadRequestException);
    await expect(service.recordConsent('auth-1', 'BAD' as any, true)).rejects.toThrow(BadRequestException);
  });

  it('records consent and writes audit trail', async () => {
    prisma.userConsent.findUnique.mockResolvedValueOnce(null);
    prisma.userConsent.upsert.mockResolvedValueOnce({ id: 'uc-1', version: '1.0' });

    await service.recordConsent('auth-1', 'TERMS', true, '127.0.0.1', 'UA');

    expect(prisma.userConsent.upsert).toHaveBeenCalled();
    expect(prisma.consentAudit.create).toHaveBeenCalled();
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ entity: 'UserConsent' }));
  });

  it('reads consent lists and audit trails', async () => {
    prisma.userConsent.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { consentType: 'TERMS', given: true, givenAt: new Date('2026-04-10T00:00:00Z'), revokedAt: null, version: '1.0' },
      ]);

    await expect(service.getConsents('auth-1')).rejects.toThrow(NotFoundException);
    const list = await service.getConsents('auth-1');
    expect(list[0].consentType).toBe('TERMS');

    prisma.userConsent.findUnique.mockResolvedValueOnce(null);
    await expect(service.getConsentAuditTrail('auth-1', 'TERMS')).resolves.toEqual([]);

    prisma.userConsent.findUnique.mockResolvedValueOnce({ id: 'uc-1' });
    prisma.consentAudit.findMany.mockResolvedValueOnce([
      { action: 'GIVEN', timestamp: new Date('2026-04-10T00:00:00Z'), ipHash: 'ipx', metadata: {} },
    ]);
    const trail = await service.getConsentAuditTrail('auth-1', 'TERMS');
    expect(trail[0].action).toBe('GIVEN');
  });

  it('checks required consents and exports gdpr package', async () => {
    prisma.userConsent.findUnique
      .mockResolvedValueOnce({ given: true })
      .mockResolvedValueOnce({ given: true });
    await expect(service.hasRequiredConsents('auth-1')).resolves.toBe(true);

    prisma.userConsent.findMany.mockResolvedValueOnce([
      { id: 'uc-1', consentType: 'TERMS', given: true, givenAt: new Date(), revokedAt: null, version: '1.0' },
    ]);
    prisma.consentAudit.findMany.mockResolvedValueOnce([{ action: 'GIVEN', timestamp: new Date() }]);

    const exportData = await service.exportConsentsForGDPR('auth-1');
    expect(exportData.authUserId).toBe('auth-1');
    expect(exportData.allConsents).toHaveLength(1);
  });

  it('rejects empty authUserId in getConsents', async () => {
    await expect(service.getConsents('')).rejects.toThrow(BadRequestException);
    await expect(service.getConsents(null as any)).rejects.toThrow(BadRequestException);
  });

  it('rejects empty authUserId or consentType in getConsentAuditTrail', async () => {
    await expect(service.getConsentAuditTrail('', 'TERMS')).rejects.toThrow(BadRequestException);
    await expect(service.getConsentAuditTrail('auth-1', '')).rejects.toThrow(BadRequestException);
    await expect(service.getConsentAuditTrail(null as any, 'TERMS')).rejects.toThrow(BadRequestException);
  });

  it('rejects empty authUserId in hasRequiredConsents', async () => {
    await expect(service.hasRequiredConsents('')).rejects.toThrow(BadRequestException);
    await expect(service.hasRequiredConsents(null as any)).rejects.toThrow(BadRequestException);
  });

  it('rejects empty authUserId in exportConsentsForGDPR', async () => {
    await expect(service.exportConsentsForGDPR('')).rejects.toThrow(BadRequestException);
    await expect(service.exportConsentsForGDPR(null as any)).rejects.toThrow(BadRequestException);
  });
});
