import { ConflictException, NotFoundException } from '@nestjs/common';
import { AchievementService } from '../../src/achievement/achievement.service';

describe('AchievementService', () => {
  const prisma = {
    achievement: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    profile: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    profileAchievement: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  let service: AchievementService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AchievementService(prisma as never);
  });

  it('creates achievement when code does not exist', async () => {
    prisma.achievement.findUnique.mockResolvedValue(null);
    prisma.achievement.create.mockResolvedValue({ id: 'a1' });

    await expect(service.create({ code: 'A1', rarity: 'legendary' } as never)).resolves.toEqual({ id: 'a1' });
    expect(prisma.achievement.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ rarity: 'LEGENDARY' }) }),
    );
  });

  it('maps invalid rarity to undefined', async () => {
    prisma.achievement.findUnique.mockResolvedValue(null);
    prisma.achievement.create.mockResolvedValue({ id: 'a2' });

    await expect(service.create({ code: 'A2', rarity: 'not-a-rarity' } as never)).resolves.toEqual({ id: 'a2' });
    expect(prisma.achievement.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ rarity: undefined }) }),
    );
  });

  it('rejects duplicate achievement code', async () => {
    prisma.achievement.findUnique.mockResolvedValue({ id: 'existing' });

    await expect(service.create({ code: 'A1' } as never)).rejects.toBeInstanceOf(ConflictException);
  });

  it('finds achievement by code or throws', async () => {
    prisma.achievement.findUnique.mockResolvedValueOnce({ code: 'A1' });
    prisma.achievement.findUnique.mockResolvedValueOnce(null);

    await expect(service.findByCode('A1')).resolves.toEqual({ code: 'A1' });
    await expect(service.findByCode('A2')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists all achievements and profile achievements', async () => {
    prisma.achievement.findMany.mockResolvedValue([{ id: 'a1' }]);
    prisma.profileAchievement.findMany.mockResolvedValue([{ id: 'pa1' }]);

    await expect(service.findAll()).resolves.toEqual([{ id: 'a1' }]);
    await expect(service.listProfileAchievements('p1')).resolves.toEqual([{ id: 'pa1' }]);
  });

  it('unlocks achievement and updates xp/level', async () => {
    prisma.achievement.findUnique.mockResolvedValue({ id: 'a1', xpReward: 400 });
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', xp: BigInt(100), level: 1 });
    prisma.profileAchievement.findFirst.mockResolvedValue(null);

    const tx = {
      profileAchievement: {
        create: jest.fn().mockResolvedValue({ id: 'pa1' }),
      },
      profile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'p1', xp: BigInt(100), level: 1 }),
        update: jest.fn().mockResolvedValue({ id: 'p1', xp: BigInt(500), level: 3 }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.unlock({ profileId: 'p1', code: 'A1' } as never);

    expect(result.leveledUp).toBe(true);
    expect(result.newLevel).toBe(3);
    expect(result.xpGained).toBe('400');
  });

  it('handles unlock without level-up and with zero reward', async () => {
    prisma.achievement.findUnique.mockResolvedValue({ id: 'a3', xpReward: 0 });
    prisma.profile.findUnique.mockResolvedValue({ id: 'p3', xp: BigInt(350), level: 2 });
    prisma.profileAchievement.findFirst.mockResolvedValue(null);

    const tx = {
      profileAchievement: {
        create: jest.fn().mockResolvedValue({ id: 'pa3' }),
      },
      profile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'p3', xp: BigInt(350), level: 2 }),
        update: jest.fn().mockResolvedValue({ id: 'p3', xp: BigInt(350), level: 2 }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.unlock({ profileId: 'p3', code: 'A3' } as never);

    expect(result.leveledUp).toBe(false);
    expect(result.previousLevel).toBe(2);
    expect(result.newLevel).toBe(2);
    expect(result.xpGained).toBe('0');
  });

  it('fails unlock when profile disappears inside transaction', async () => {
    prisma.achievement.findUnique.mockResolvedValue({ id: 'a4', xpReward: 10 });
    prisma.profile.findUnique.mockResolvedValue({ id: 'p4', xp: BigInt(100), level: 2 });
    prisma.profileAchievement.findFirst.mockResolvedValue(null);

    const tx = {
      profileAchievement: {
        create: jest.fn().mockResolvedValue({ id: 'pa4' }),
      },
      profile: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
      },
    };

    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    await expect(service.unlock({ profileId: 'p4', code: 'A4' } as never)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails unlock when achievement or profile does not exist', async () => {
    prisma.achievement.findUnique.mockResolvedValueOnce(null);
    await expect(service.unlock({ profileId: 'p1', code: 'A1' } as never)).rejects.toBeInstanceOf(NotFoundException);

    prisma.achievement.findUnique.mockResolvedValueOnce({ id: 'a1', xpReward: 100 });
    prisma.profile.findUnique.mockResolvedValueOnce(null);
    await expect(service.unlock({ profileId: 'p1', code: 'A1' } as never)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails unlock when already unlocked', async () => {
    prisma.achievement.findUnique.mockResolvedValue({ id: 'a1', xpReward: 100 });
    prisma.profile.findUnique.mockResolvedValue({ id: 'p1', xp: BigInt(10), level: 1 });
    prisma.profileAchievement.findFirst.mockResolvedValue({ id: 'pa1' });

    await expect(service.unlock({ profileId: 'p1', code: 'A1' } as never)).rejects.toBeInstanceOf(ConflictException);
  });
});
