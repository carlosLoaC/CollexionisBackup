import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { OrganizationService } from '../../src/organization/organization.service';

describe('OrganizationService', () => {
  const prisma = {
    organization: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    organizationProfile: {
      create: jest.fn(),
      update: jest.fn(),
    },
    organizationSettings: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    actor: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    actorMembership: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    actorReputationEvent: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  let service: OrganizationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OrganizationService(prisma as never);
  });

  it('creates organization and profile in a transaction', async () => {
    const tx = {
      organization: {
        create: jest.fn().mockResolvedValue({ id: 'org-1', legalName: 'Org Legal' }),
      },
      organizationProfile: {
        create: jest.fn().mockResolvedValue({ organizationId: 'org-1', description: 'desc' }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.create({
      legalName: 'Org Legal',
      publicName: 'Org',
      organizationType: 'TEAM',
      countryCode: 'CO',
    } as never);

    expect(result).toEqual(expect.objectContaining({ id: 'org-1', profile: expect.any(Object) }));
  });

  it('finds organization or throws not found', async () => {
    prisma.organization.findUnique.mockResolvedValueOnce({ id: 'org-1' }).mockResolvedValueOnce(null);

    await expect(service.findOne('org-1')).resolves.toEqual({ id: 'org-1' });
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates settings with uppercase currency and rejects duplicates', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'org-1' } as never);
    prisma.organizationSettings.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'set-1' });
    prisma.organizationSettings.create.mockResolvedValue({ id: 'set-1', preferredCurrency: 'USD' });

    await expect(
      service.createSettings({ organizationId: 'org-1', preferredCurrency: 'usd' } as never),
    ).resolves.toEqual({ id: 'set-1', preferredCurrency: 'USD' });

    await expect(service.createSettings({ organizationId: 'org-1' } as never)).rejects.toBeInstanceOf(ConflictException);
  });

  it('gets and updates settings, including not-found branches', async () => {
    prisma.organizationSettings.findUnique
      .mockResolvedValueOnce({ id: 'set-1', organizationId: 'org-1' })
      .mockResolvedValueOnce({ id: 'set-1', organizationId: 'org-1' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.organizationSettings.update.mockResolvedValue({ id: 'set-1', preferredCurrency: 'COP' });

    await expect(service.getSettings('org-1')).resolves.toEqual({ id: 'set-1', organizationId: 'org-1' });
    await expect(service.updateSettings('org-1', { preferredCurrency: 'cop' } as never)).resolves.toEqual({
      id: 'set-1',
      preferredCurrency: 'COP',
    });

    await expect(service.getSettings('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateSettings('missing', {} as never)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('validates membership creation and duplicate membership', async () => {
    prisma.actor.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'org-actor', actorType: 'ORGANIZATION' });

    await expect(
      service.addMember({ actorId: 'user-1', organizationActorId: 'org-actor' } as never),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.actor.findUnique
      .mockResolvedValueOnce({ id: 'user-1', actorType: 'INDIVIDUAL' })
      .mockResolvedValueOnce({ id: 'org-actor', actorType: 'ORGANIZATION' });
    prisma.actorMembership.findFirst.mockResolvedValueOnce({ id: 'm1' });

    await expect(
      service.addMember({ actorId: 'user-1', organizationActorId: 'org-actor' } as never),
    ).rejects.toBeInstanceOf(ConflictException);

    prisma.actor.findUnique
      .mockResolvedValueOnce({ id: 'user-1', actorType: 'INDIVIDUAL' })
      .mockResolvedValueOnce({ id: 'org-actor', actorType: 'INDIVIDUAL' });

    await expect(
      service.addMember({ actorId: 'user-1', organizationActorId: 'org-actor' } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates membership when actors are valid and no duplicate exists', async () => {
    prisma.actor.findUnique
      .mockResolvedValueOnce({ id: 'user-1', actorType: 'INDIVIDUAL' })
      .mockResolvedValueOnce({ id: 'org-actor', actorType: 'ORGANIZATION' });
    prisma.actorMembership.findFirst.mockResolvedValue(null);
    prisma.actorMembership.create.mockResolvedValue({ id: 'm2', actorId: 'user-1' });

    await expect(
      service.addMember({ actorId: 'user-1', organizationActorId: 'org-actor' } as never),
    ).resolves.toEqual({ id: 'm2', actorId: 'user-1' });
  });

  it('updates and removes membership with not-found and success branches', async () => {
    prisma.actorMembership.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'm1' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'm1' });
    prisma.actorMembership.update
      .mockResolvedValueOnce({ id: 'm1', role: 'admin' })
      .mockResolvedValueOnce({ id: 'm1', status: 'REVOKED' });

    await expect(service.updateMembership('m1', { role: 'admin' } as never)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateMembership('m1', { role: 'admin' } as never)).resolves.toEqual({ id: 'm1', role: 'admin' });
    await expect(service.removeMember('m1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeMember('m1')).resolves.toEqual({ id: 'm1', status: 'REVOKED' });
  });

  it('retrieves members list and computes stats with and without actor', async () => {
    prisma.actorMembership.findMany.mockResolvedValue([{ id: 'm1' }]);
    prisma.actorMembership.count.mockResolvedValue(4);
    jest.spyOn(service, 'findOne')
      .mockResolvedValueOnce({
        id: 'org-1',
        legalName: 'Org',
        publicName: 'Org',
        organizationType: 'TEAM',
        status: 'ACTIVE',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        actor: { id: 'actor-1', reputationScore: BigInt(20), trustLevel: 3 },
        profile: { completedTransactions: BigInt(9) },
      } as never)
      .mockResolvedValueOnce({
        id: 'org-2',
        legalName: 'Org 2',
        publicName: 'Org 2',
        organizationType: 'TEAM',
        status: 'PENDING',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        actor: null,
        profile: null,
      } as never);

    await expect(service.getMembers('actor-1')).resolves.toEqual([{ id: 'm1' }]);

    await expect(service.getStats('org-1')).resolves.toEqual(
      expect.objectContaining({
        reputationScore: '20',
        trustLevel: 3,
        completedTransactions: '9',
        memberCount: 4,
      }),
    );

    await expect(service.getStats('org-2')).resolves.toEqual(
      expect.objectContaining({
        reputationScore: '0',
        trustLevel: 1,
        completedTransactions: '0',
      }),
    );
  });

  it('throws when adding reputation for non-organization actor', async () => {
    prisma.actor.findUnique.mockResolvedValue({ id: 'actor-1', actorType: 'INDIVIDUAL' });

    await expect(service.addReputation('actor-1', { source: 'manual', delta: 1 } as never)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws when updating profile without organization profile', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'org-1', profile: null } as never);

    await expect(service.updateProfile('org-1', { description: 'x' } as never)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns organizations list with filters', async () => {
    prisma.organization.findMany.mockResolvedValue([{ id: 'org-1' }]);

    await expect(service.findAll({ status: 'ACTIVE', type: 'COMPANY' })).resolves.toEqual([{ id: 'org-1' }]);
    expect(prisma.organization.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'ACTIVE', organizationType: 'COMPANY' }),
      }),
    );
  });

  it('adds organization reputation through transaction', async () => {
    prisma.actor.findUnique.mockResolvedValue({
      id: 'org-actor',
      actorType: 'ORGANIZATION',
      reputationScore: 10,
    });

    const tx = {
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-1' }),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'org-actor', reputationScore: 15 }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.addReputation('org-actor', { source: 'manual', delta: 5 } as never);

    expect(result.newScore).toBe('15');
    expect(tx.actorReputationEvent.create).toHaveBeenCalled();
  });

  it('removes organization with actor soft-disable', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({
      id: 'org-1',
      actor: { id: 'actor-1' },
    } as never);

    prisma.actor.update.mockResolvedValue({ id: 'actor-1', status: 'DISABLED' });
    prisma.organization.update.mockResolvedValue({ id: 'org-1', status: 'SUSPENDED' });

    await expect(service.remove('org-1')).resolves.toEqual({ message: 'Organization deactivated successfully' });
    expect(prisma.actor.update).toHaveBeenCalled();
    expect(prisma.organization.update).toHaveBeenCalledWith({
      where: { id: 'org-1' },
      data: { status: 'SUSPENDED' },
    });
  });
});
