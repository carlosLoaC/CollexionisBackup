import { ActorOrchestrationService } from '../../src/actor/actor-orchestration.service';

describe('ActorOrchestrationService', () => {
  const tx: any = {
    profile: { findUnique: jest.fn(), create: jest.fn() },
    userSettings: { create: jest.fn() },
    actor: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    actorReputationEvent: { count: jest.fn(), create: jest.fn() },
    achievement: { findFirst: jest.fn() },
    profileAchievement: { findFirst: jest.fn(), create: jest.fn() },
    organization: { create: jest.fn() },
    actorMembership: { create: jest.fn() },
  };

  const prisma: any = {
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };

  let service: ActorOrchestrationService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: any) => fn(tx));
    service = new ActorOrchestrationService(prisma);
  });

  it('creates individual actor cascade from scratch', async () => {
    tx.profile.findUnique.mockResolvedValueOnce(null);
    tx.profile.findUnique.mockResolvedValueOnce(null);
    tx.profile.create.mockResolvedValueOnce({ id: 'p1', userSettings: null });
    tx.userSettings.create.mockResolvedValueOnce({ id: 'us1' });
    tx.actor.findFirst.mockResolvedValueOnce(null);
    tx.actor.create.mockResolvedValueOnce({ id: 'a1', actorType: 'INDIVIDUAL', role: 'COLLECTOR', status: 'ACTIVE', authUserId: 'auth-1', profileId: 'p1' });
    tx.actorReputationEvent.count.mockResolvedValueOnce(0);
    tx.achievement.findFirst.mockResolvedValueOnce({ id: 'ach1' });
    tx.profileAchievement.findFirst.mockResolvedValueOnce(null);

    const result = await service.createIndividualActorCascade('auth-1', 'u@mail.com', 'User', 'user');
    expect(result.actor.id).toBe('a1');
    expect(tx.actorReputationEvent.create).toHaveBeenCalled();
    expect(tx.profileAchievement.create).toHaveBeenCalled();
  });

  it('updates existing actor/profile and skips duplicate bootstrap records', async () => {
    tx.profile.findUnique.mockResolvedValueOnce({ id: 'p2', userSettings: { id: 'us2' } });
    tx.actor.findFirst.mockResolvedValueOnce({ id: 'a2', profileId: null });
    tx.actor.update.mockResolvedValueOnce({ id: 'a2', actorType: 'INDIVIDUAL', role: 'COLLECTOR', status: 'ACTIVE', authUserId: 'auth-2', profileId: 'p2' });
    tx.actorReputationEvent.count.mockResolvedValueOnce(1);
    tx.achievement.findFirst.mockResolvedValueOnce({ id: 'ach1' });
    tx.profileAchievement.findFirst.mockResolvedValueOnce({ id: 'pa1' });

    const result = await service.createIndividualActorCascade('auth-2', 'u2@mail.com');
    expect(result.actor.id).toBe('a2');
    expect(tx.actorReputationEvent.create).not.toHaveBeenCalled();
    expect(tx.profileAchievement.create).not.toHaveBeenCalled();
  });

  it('creates organization actor cascade with optional owner membership', async () => {
    tx.organization.create.mockResolvedValueOnce({ id: 'org-1' });
    tx.actor.create.mockResolvedValueOnce({ id: 'org-actor-1', actorType: 'ORGANIZATION', role: undefined, status: 'ACTIVE', organizationId: 'org-1' });

    const result = await service.createOrganizationActorCascade('Legal Name', 'Public Name', 'COMPANY' as any, 'CO', 'owner-actor-1');
    expect(result.actor.organizationId).toBe('org-1');
    expect(tx.actorMembership.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'OWNER' }) }));
  });

  it('bubbles transaction errors', async () => {
    prisma.$transaction.mockImplementationOnce(async () => {
      throw new Error('tx failed');
    });

    await expect(service.createOrganizationActorCascade('L', 'P', 'COMPANY' as any)).rejects.toThrow('tx failed');
  });
});
