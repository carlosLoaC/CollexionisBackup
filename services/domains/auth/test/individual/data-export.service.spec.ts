import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataExportService } from '../../src/individual/data-export.service';

jest.mock('@collexionis/lib/utils', () => ({
  ...jest.requireActual('@collexionis/lib/utils'),
  emitAuthEvent: jest.fn().mockResolvedValue(undefined),
}));

describe('DataExportService', () => {
  const prisma = {
    actor: { findUnique: jest.fn() },
    userConsent: { findMany: jest.fn() },
    auditLog: { findMany: jest.fn() },
    userCollection: { findMany: jest.fn() },
    userItem: { findMany: jest.fn() },
    follow: { findMany: jest.fn() },
  } as any;

  const audit = { logAction: jest.fn() } as any;
  let service: DataExportService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DataExportService(prisma, audit);
  });

  it('validates and handles missing actor', async () => {
    await expect(service.generateDataExport('')).rejects.toThrow(BadRequestException);
    prisma.actor.findUnique.mockResolvedValueOnce(null);
    await expect(service.generateDataExport('auth-1')).rejects.toThrow(NotFoundException);
  });

  it('generates full export for individual and logs event', async () => {
    prisma.actor.findUnique.mockResolvedValueOnce({
      id: 'actor-1', actorType: 'INDIVIDUAL', role: 'COLLECTOR', status: 'ACTIVE',
      createdAt: new Date('2026-04-10T00:00:00Z'), lastActiveAt: new Date('2026-04-11T00:00:00Z'),
      profile: { id: 'p1', username: 'u1', displayName: 'User 1', authUserId: 'auth-1', countryCode: 'CO', city: 'Bogota', locale: 'es', timezone: 'America/Bogota' },
    });
    prisma.userConsent.findMany
      .mockResolvedValueOnce([{ consentType: 'TERMS', given: true, givenAt: new Date(), revokedAt: null, version: '1.0' }])
      .mockResolvedValueOnce([{ consentType: 'TERMS', consentAudits: [{ action: 'GIVEN', timestamp: new Date(), metadata: {} }] }]);
    prisma.auditLog.findMany.mockResolvedValueOnce([{ action: 'login_success', entity: 'Auth', entityId: '1', result: 'SUCCESS', severity: 'LOW', reason: 'ok', errorCode: null, createdAt: new Date(), metadata: {} }]);
    prisma.userCollection.findMany.mockResolvedValueOnce([{ CollectionId: 'c1', Nickname: 'N1', CreatedAt: new Date() }]);
    prisma.userItem.findMany.mockResolvedValueOnce([{ ItemId: 'i1', Nickname: 'I1', Condition: 'MINT', CreatedAt: new Date() }]);
    prisma.follow.findMany.mockResolvedValueOnce([{ followerActorId: 'a2', createdAt: new Date() }]).mockResolvedValueOnce([{ followingActorId: 'a3', createdAt: new Date() }]);

    const result = await service.generateDataExport('auth-1', true, true);
    expect(result.actor.id).toBe('actor-1');
    expect(result.inventory?.collectionsCount).toBe(1);
    expect(result.social?.followersCount).toBe(1);
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'gdpr_data_export' }));
  });

  it('returns json and csv export files', async () => {
    prisma.actor.findUnique.mockResolvedValue({
      id: 'actor-2', actorType: 'ORGANIZATION', role: 'SYSTEM', status: 'ACTIVE',
      createdAt: new Date(), lastActiveAt: null, profile: null,
    });
    prisma.userConsent.findMany.mockResolvedValue([]);
    prisma.auditLog.findMany.mockResolvedValue([]);

    const json = await service.getExportFile('auth-2', 'json');
    const csv = await service.getExportFile('auth-2', 'csv');

    expect(json).toContain('"authentication"');
    expect(csv).toContain('Data Category,Key,Value');
  });
});
