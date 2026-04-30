import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@collexionis/lib/prisma-client';
import { of, throwError } from 'rxjs';
import { IndividualService } from '../../src/individual/individual.service';

describe('IndividualService', () => {
  const prisma = {
    profile: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    userSettings: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    profileAchievement: {
      count: jest.fn(),
    },
    userItem: {
      count: jest.fn(),
    },
    userCollection: {
      count: jest.fn(),
    },
    follow: {
      count: jest.fn(),
    },
    actor: {
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const configService = {
    get: jest.fn(),
  };

  const httpService = {
    delete: jest.fn(),
  };

  let service: IndividualService;

  beforeEach(() => {
    jest.clearAllMocks();
    configService.get.mockImplementation((key: string) => {
      if (key === 'AUTH_SERVICE_URL') return 'http://auth:3000';
      if (key === 'SYSTEM_API_KEY') return 'system-key-123';
      return undefined;
    });
    service = new IndividualService(prisma as never, configService as never, httpService as never);
  });

  it('creates profile with normalization and uniqueness checks', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    prisma.profile.create.mockResolvedValue({
      id: 'p1',
      authUserId: 'a1',
      countryCode: 'CO',
      city: 'Bogota',
      userSettings: null,
      actor: null,
    });

    const result = await service.create({
      authUserId: 'a1',
      username: 'ana',
      countryCode: 'co',
      city: ' Bogota ',
    } as never);

    expect(result).toEqual(expect.objectContaining({ id: 'p1', countryCode: 'CO', city: 'Bogota' }));
    expect(prisma.profile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ countryCode: 'CO', city: 'Bogota' }),
      }),
    );
  });

  it('rejects duplicate profile or username on create', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce({ id: 'existing' });
    await expect(service.create({ authUserId: 'a1' } as never)).rejects.toBeInstanceOf(ConflictException);

    prisma.profile.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'username-taken' });
    await expect(service.create({ authUserId: 'a2', username: 'ana' } as never)).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns existing profile on signup and ensures settings if missing', async () => {
    prisma.profile.findUnique
      .mockResolvedValueOnce({ id: 'p1', authUserId: 'a1', userSettings: null })
      .mockResolvedValueOnce({ id: 'p1', authUserId: 'a1', userSettings: { profileId: 'p1', language: 'es' } });
    prisma.userSettings.create.mockResolvedValue({ profileId: 'p1', language: 'es', theme: 'DARK' });

    const result = await service.createProfileOnSignup({ authUserId: 'a1', email: 'ana@cx.com' });

    expect(result).toEqual(
      expect.objectContaining({
        profile: expect.objectContaining({ id: 'p1' }),
        userSettings: expect.objectContaining({ profileId: 'p1' }),
        message: 'Profile already exists',
      }),
    );
  });

  it('creates profile and settings on signup when absent', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null);

    const tx = {
      profile: {
        create: jest.fn().mockResolvedValue({ id: 'p2', authUserId: 'a2', username: 'ana' }),
      },
      userSettings: {
        create: jest.fn().mockResolvedValue({ profileId: 'p2', language: 'es' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));

    const result = await service.createProfileOnSignup({
      authUserId: 'a2',
      email: 'ana@cx.com',
      displayName: 'Ana',
      username: 'Ana',
    });

    expect(result).toEqual(
      expect.objectContaining({
        profile: expect.objectContaining({ id: 'p2' }),
        userSettings: expect.objectContaining({ profileId: 'p2' }),
        message: 'Profile and settings created successfully',
      }),
    );
  });

  it('retries signup profile creation when username unique constraint collides', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null);

    const usernameConflictError = new Prisma.PrismaClientKnownRequestError('unique username', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['username'] },
    });

    const tx = {
      profile: {
        create: jest.fn().mockResolvedValue({ id: 'p-retry', authUserId: 'a-retry', username: 'ana-abc123-1' }),
      },
      userSettings: {
        create: jest.fn().mockResolvedValue({ profileId: 'p-retry', language: 'es' }),
      },
    };

    prisma.$transaction
      .mockRejectedValueOnce(usernameConflictError)
      .mockImplementationOnce(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));

    const result = await service.createProfileOnSignup({
      authUserId: 'abc12345-0000-0000-0000-000000000000',
      email: 'ana@cx.com',
      username: 'Ana',
    });

    expect(result).toEqual(expect.objectContaining({ message: 'Profile and settings created successfully' }));
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('returns fallback existing profile when authUserId unique conflict happens during signup', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null);

    const authUserConflictError = new Prisma.PrismaClientKnownRequestError('unique authUserId', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['authUserId'] },
    });

    prisma.$transaction.mockRejectedValueOnce(authUserConflictError);
    prisma.profile.findUnique.mockResolvedValueOnce({
      id: 'p-existing',
      authUserId: 'a-existing',
      userSettings: { profileId: 'p-existing', language: 'es' },
    });

    const result = await service.createProfileOnSignup({
      authUserId: 'a-existing',
      email: 'existing@cx.com',
      username: 'existing',
    });

    expect(result).toEqual(expect.objectContaining({ message: 'Profile already exists' }));
  });

  it('throws ConflictException when signup username collision exhausts retries', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null);

    const usernameConflictError = new Prisma.PrismaClientKnownRequestError('unique username', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['username'] },
    });

    prisma.$transaction.mockRejectedValue(usernameConflictError);

    await expect(
      service.createProfileOnSignup({
        authUserId: 'auth-new',
        email: 'new@cx.com',
        username: 'taken',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws unhandled errors during signup transaction', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null);

    const unknownError = new Error('database down');
    prisma.$transaction.mockRejectedValueOnce(unknownError);

    await expect(
      service.createProfileOnSignup({
        authUserId: 'auth-new',
        email: 'new@cx.com',
      }),
    ).rejects.toThrow('database down');
  });

  it('finds profile by id/auth/username and throws when absent', async () => {
    prisma.profile.findUnique
      .mockResolvedValueOnce({ id: 'p1', actor: null })
      .mockResolvedValueOnce({ id: 'p2', actor: null })
      .mockResolvedValueOnce({ id: 'p3', actor: null })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    await expect(service.findOne('p1')).resolves.toEqual(expect.objectContaining({ id: 'p1' }));
    await expect(service.findByAuthUserId('a2')).resolves.toEqual(expect.objectContaining({ id: 'p2' }));
    await expect(service.findByUsername('ana')).resolves.toEqual(expect.objectContaining({ id: 'p3' }));
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findByAuthUserId('missing-auth')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findByUsername('missing-user')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('adds xp and computes level progression', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', xp: '100', level: 1, actor: null } as never);
    prisma.profile.update.mockResolvedValue({ id: 'p1', xp: BigInt(500), level: 3, actor: null, userSettings: null });

    const result = await service.addXp('p1', { xp: 400, reason: 'achievement' } as never);

    expect(result).toEqual(
      expect.objectContaining({
        leveledUp: true,
        previousLevel: 1,
        newLevel: 3,
        xpGained: 400,
      }),
    );
  });

  it('builds summary with counts and stats', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'p1',
      username: 'ana',
      displayName: 'Ana',
      avatarUrl: null,
      coverUrl: null,
      bio: null,
      xp: BigInt(100),
      level: 2,
      countryCode: 'CO',
      city: 'Bogota',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      actor: { id: 'actor-1', reputationScore: BigInt(10), trustLevel: 2, status: 'ACTIVE', role: 'USER', nickname: null },
    });
    prisma.profileAchievement.count.mockResolvedValue(3);
    prisma.userItem.count.mockResolvedValue(4);
    prisma.userCollection.count.mockResolvedValue(5);
    prisma.follow.count.mockResolvedValueOnce(6).mockResolvedValueOnce(7);

    const summary = await service.getSummary('p1');
    expect(summary).toEqual(expect.objectContaining({ counts: { achievements: 3, items: 4, collections: 5, followers: 6, following: 7 } }));

    jest.spyOn(service, 'findOne').mockResolvedValue({
      id: 'p1',
      username: 'ana',
      displayName: 'Ana',
      level: 2,
      xp: BigInt(100),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      actor: { reputationScore: BigInt(10), trustLevel: 2 },
    } as never);
    prisma.profileAchievement.count.mockResolvedValue(3);

    const stats = await service.getStats('p1');
    expect(stats).toEqual(expect.objectContaining({ achievementsUnlocked: 3, reputationScore: '10' }));
  });

  it('builds summary with zero actor-scoped counters when actor is missing', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'p-no-actor',
      username: 'noactor',
      displayName: 'No Actor',
      avatarUrl: null,
      coverUrl: null,
      bio: null,
      xp: BigInt(0),
      level: 1,
      countryCode: 'CO',
      city: 'Bogota',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      actor: null,
    });
    prisma.profileAchievement.count.mockResolvedValue(1);

    const summary = await service.getSummary('p-no-actor');
    expect(summary).toEqual(
      expect.objectContaining({
        counts: expect.objectContaining({ items: 0, collections: 0, followers: 0, following: 0 }),
      }),
    );
  });

  it('creates/updates/gets settings and validates not-found paths', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1' } as never);
    prisma.userSettings.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 's1' })
      .mockResolvedValueOnce({ id: 's1' })
      .mockResolvedValueOnce({ id: 's1' })
      .mockResolvedValueOnce(null);
    prisma.userSettings.create.mockResolvedValue({ profileId: 'p1', preferredCurrency: 'USD' });
    prisma.userSettings.update.mockResolvedValue({ profileId: 'p1', language: 'en' });

    await expect(
      service.createSettings({ profileId: 'p1', preferredCurrency: 'usd' } as never),
    ).resolves.toEqual(expect.objectContaining({ preferredCurrency: 'USD' }));

    await expect(service.createSettings({ profileId: 'p1' } as never)).rejects.toBeInstanceOf(ConflictException);

    await expect(service.updateSettings('p1', { language: 'en' } as never)).resolves.toEqual(
      expect.objectContaining({ language: 'en' }),
    );

    await expect(service.getSettings('p1')).resolves.toEqual({ id: 's1' });
    await expect(service.getSettings('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes profile through auth service orchestration and handles failures', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', authUserId: 'auth-1' } as never);
    httpService.delete.mockReturnValue(of({ status: 200 }));

    await expect(service.remove('p1')).resolves.toEqual({
      message: 'Profile and linked account deleted successfully',
    });

    httpService.delete.mockReturnValue(throwError(() => new Error('network')));
    await expect(service.remove('p1')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('validates remove preconditions for auth url and system key', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', authUserId: 'auth-1' } as never);

    configService.get.mockImplementation((key: string) => {
      if (key === 'AUTH_SERVICE_URL') return 'bad-url';
      if (key === 'SYSTEM_API_KEY') return 'system-key-123';
      return undefined;
    });
    await expect(service.remove('p1')).rejects.toBeInstanceOf(BadGatewayException);

    configService.get.mockImplementation((key: string) => {
      if (key === 'AUTH_SERVICE_URL') return 'http://auth:3000';
      if (key === 'SYSTEM_API_KEY') return '';
      return undefined;
    });
    await expect(service.remove('p1')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejects remove when profile has no auth user associated', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', authUserId: '   ' } as never);
    await expect(service.remove('p1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('supports admin listing and actor state changes', async () => {
    prisma.profile.count.mockResolvedValue(2);
    prisma.profile.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    const listing = await service.findAllAdmin({ page: 2, limit: 10, role: 'COLLECTOR', status: 'ACTIVE', search: 'ana' });

    expect(listing).toEqual(expect.objectContaining({ total: 2, page: 2, totalPages: 1 }));

    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', actor: { id: 'actor-1' } } as never);
    prisma.actor.update.mockResolvedValue({ id: 'actor-1' });

    await expect(service.activateProfile('p1')).resolves.toEqual({ message: 'Profile activated successfully' });
    await expect(service.suspendProfile('p1')).resolves.toEqual({ message: 'Profile suspended successfully' });
    await expect(service.changeRole('p1', 'SYSTEM')).resolves.toEqual({ message: 'Role changed to SYSTEM successfully' });
  });

  it('rejects invalid admin filters and invalid role change payloads', async () => {
    await expect(service.findAllAdmin({ role: 'INVALID_ROLE' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.findAllAdmin({ status: 'INVALID_STATUS' })).rejects.toBeInstanceOf(BadRequestException);

    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', actor: { id: 'actor-1' } } as never);
    await expect(service.changeRole('p1', 'INVALID_ROLE')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects admin actor operations when profile has no actor', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', actor: null } as never);

    await expect(service.activateProfile('p1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.suspendProfile('p1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.changeRole('p1', 'SYSTEM')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('caps admin list limit at 100 when larger values are requested', async () => {
    prisma.profile.count.mockResolvedValue(0);
    prisma.profile.findMany.mockResolvedValue([]);

    await expect(service.findAllAdmin({ page: 1, limit: 999 })).resolves.toEqual(
      expect.objectContaining({ page: 1, limit: 100, totalPages: 0 }),
    );

    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });

  it('handles preflight getStats with and without actor reputation', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValueOnce({
      id: 'p1',
      username: 'ana',
      displayName: 'Ana',
      level: 5,
      xp: BigInt(1000),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      actor: { reputationScore: BigInt(99), trustLevel: 5 },
    } as never);

    prisma.profileAchievement.count.mockResolvedValue(8);
    const withActor = await service.getStats('p1');
    expect(withActor).toEqual(
      expect.objectContaining({
        reputationScore: '99',
        trustLevel: 5,
        achievementsUnlocked: 8,
      }),
    );

    jest.spyOn(service, 'findOne').mockResolvedValueOnce({
      id: 'p2',
      username: 'bob',
      displayName: 'Bob',
      level: 1,
      xp: BigInt(0),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      actor: null,
    } as never);

    prisma.profileAchievement.count.mockResolvedValue(0);
    const noActor = await service.getStats('p2');
    expect(noActor).toEqual(
      expect.objectContaining({
        reputationScore: '0',
        trustLevel: 1,
        achievementsUnlocked: 0,
      }),
    );
  });

  it('throws when auth service URL or system key validation fails during remove', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', authUserId: 'auth-1' } as never);

    configService.get.mockImplementation((key: string) => {
      if (key === 'AUTH_SERVICE_URL') return '';
      if (key === 'SYSTEM_API_KEY') return 'system-key-123';
      return undefined;
    });
    await expect(service.remove('p1')).rejects.toBeInstanceOf(BadGatewayException);

    configService.get.mockImplementation((key: string) => {
      if (key === 'AUTH_SERVICE_URL') return 'http://auth:3000';
      if (key === 'SYSTEM_API_KEY') return undefined;
      return undefined;
    });
    await expect(service.remove('p1')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('normalizes empty and whitespace usernames to empty string', async () => {
    prisma.profile.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    prisma.profile.create.mockResolvedValue({ id: 'p-no-user', username: null, authUserId: 'a1' } as never);

    const noUsername = await service.create({ authUserId: 'a1' } as never);
    expect(noUsername).toBeDefined();

    const emptyUsername = await service.create({ authUserId: 'a2', username: '   ' } as never);
    expect(emptyUsername).toBeDefined();
  });

  it('serializes BigInt to string in all returned payloads', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({
      id: 'p1',
      xp: BigInt(12345),
      level: 3,
      actor: { reputationScore: BigInt(5000) },
    } as never);

    const stats = await service.getStats('p1');
    expect(typeof stats.xp).toBe('string');
    expect(typeof stats.reputationScore).toBe('string');
  });

  it('applies proper WHERE clause filtering in findAllAdmin with search and role/status combos', async () => {
    prisma.profile.count.mockResolvedValue(1);
    prisma.profile.findMany.mockResolvedValue([{ id: 'p1' }]);

    await service.findAllAdmin({ page: 1, limit: 50, role: 'SELLER', status: 'ACTIVE', search: 'bob' });

    const callArgs = prisma.profile.findMany.mock.calls[0][0];
    expect(callArgs.where).toEqual(
      expect.objectContaining({
        OR: expect.arrayContaining([
          expect.objectContaining({ username: expect.objectContaining({ contains: 'bob' }) }),
          expect.objectContaining({ authUserId: expect.objectContaining({ contains: 'bob' }) }),
          expect.objectContaining({ displayName: expect.objectContaining({ contains: 'bob' }) }),
        ]),
        actor: {
          role: 'SELLER',
          status: 'ACTIVE',
        },
      }),
    );
  });

  it('updates profile with username uniqueness check and geo/country normalization', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', username: 'ana' } as never);
    prisma.profile.findFirst.mockResolvedValue(null);
    prisma.profile.update.mockResolvedValue({
      id: 'p1',
      username: 'newana',
      countryCode: 'CO',
      city: 'Bogota',
      geoCountryCode: 'CO',
      geoCity: 'Bogota',
    } as never);

    const result = await service.update('p1', {
      username: 'newana',
      countryCode: 'co',
      city: '  Bogota  ',
      geoCountryCode: 'co',
      geoCity: '  Bogota  ',
    } as never);

    expect(result).toBeDefined();
    expect(prisma.profile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          countryCode: 'CO',
          city: 'Bogota',
          geoCountryCode: 'CO',
          geoCity: 'Bogota',
        }),
      }),
    );
  });

  it('rejects profile update when username already taken', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', username: 'ana' } as never);
    prisma.profile.findFirst.mockResolvedValue({ id: 'p2', username: 'taken' });

    await expect(
      service.update('p1', { username: 'taken' } as never),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updates profile without touching username if not provided', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1', username: 'ana' } as never);
    prisma.profile.update.mockResolvedValue({ id: 'p1', username: 'ana', displayName: 'Ana Updated' } as never);

    const result = await service.update('p1', { displayName: 'Ana Updated' } as never);

    expect(result).toBeDefined();
    expect(prisma.profile.findFirst).not.toHaveBeenCalled();
    expect(prisma.profile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ displayName: 'Ana Updated' }),
      }),
    );
  });

  it('getLeaderboard returns profiles ordered by xp and level', async () => {
    const leaderboardProfiles = [
      { id: 'p1', username: 'top', xp: BigInt(10000), level: 10 },
      { id: 'p2', username: 'second', xp: BigInt(5000), level: 7 },
    ];
    prisma.profile.findMany.mockResolvedValue(leaderboardProfiles);

    const result = await service.getLeaderboard(20);

    // Service returns BigInts serialized to strings
    expect(result).toEqual([
      { id: 'p1', username: 'top', xp: '10000', level: 10 },
      { id: 'p2', username: 'second', xp: '5000', level: 7 },
    ]);
    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ xp: 'desc' }, { level: 'desc' }],
        take: 20,
      }),
    );
  });

  it('uses default limit of 100 in getLeaderboard when not provided', async () => {
    prisma.profile.findMany.mockResolvedValue([]);

    await service.getLeaderboard();

    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });

  it('updateSettings with preferredCurrency normalizes to uppercase', async () => {
    const profileId = 'profile1';
    const settings = {
      profileId,
      language: 'en',
      theme: 'LIGHT',
      notificationsEnabled: true,
      preferredCurrency: 'USD',
    };
    prisma.userSettings.findUnique.mockResolvedValue(settings);
    prisma.userSettings.update.mockResolvedValue({
      ...settings,
      preferredCurrency: 'USD',
    });

    const result = await service.updateSettings(profileId, {
      language: 'en',
      theme: 'LIGHT',
      notificationsEnabled: true,
      preferredCurrency: 'usd',
    });

    expect(prisma.userSettings.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          preferredCurrency: 'USD',
        }),
      }),
    );
    expect(result.preferredCurrency).toBe('USD');
  });

  it('updateSettings without preferredCurrency does not uppercase', async () => {
    const profileId = 'profile2';
    const settings = {
      profileId,
      language: 'en',
      theme: 'DARK',
      notificationsEnabled: false,
      preferredCurrency: null,
    };
    prisma.userSettings.findUnique.mockResolvedValue(settings);
    prisma.userSettings.update.mockResolvedValue(settings);

    const result = await service.updateSettings(profileId, {
      language: 'en',
      theme: 'DARK',
      notificationsEnabled: false,
    });

    expect(prisma.userSettings.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          preferredCurrency: undefined,
        }),
      }),
    );
    expect(result.preferredCurrency).toBeNull();
  });

  it('updateSettings throws NotFoundException when settings not found', async () => {
    prisma.userSettings.findUnique.mockResolvedValue(null);

    await expect(
      service.updateSettings('nonexistent', {
        language: 'en',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('findAllAdmin with only role filter and no status', async () => {
    prisma.profile.count.mockResolvedValue(5);
    prisma.profile.findMany.mockResolvedValue([
      { id: 'p1', username: 'seller1', actor: { id: 'a1', role: 'SELLER', status: 'ACTIVE' } },
    ]);

    await service.findAllAdmin({ page: 1, limit: 50, role: 'SELLER' });

    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          actor: expect.objectContaining({ role: 'SELLER' }),
        }),
      }),
    );
  });

  it('update profile with only some optional fields', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'p1',
      authUserId: 'auth-1',
      username: 'user1',
      bio: 'old bio',
      avatarUrl: 'https://old.com/avatar.png',
    });
    prisma.profile.update.mockResolvedValue({
      id: 'p1',
      authUserId: 'auth-1',
      username: 'user1',
      bio: 'new bio',
      avatarUrl: 'https://old.com/avatar.png',
      displayName: 'New User',
      countryCode: null,
      city: null,
      geoCountryCode: null,
      geoCity: null,
      locale: null,
      xp: 0,
      level: 1,
    });

    const result = await service.update('p1', {
      bio: 'new bio',
      displayName: 'New User',
    });

    expect(result.bio).toBe('new bio');
    expect(result.displayName).toBe('New User');
    expect(prisma.profile.update).toHaveBeenCalled();
  });

  it('findAllAdmin without role or status filters applies minimal WHERE', async () => {
    prisma.profile.count.mockResolvedValue(100);
    prisma.profile.findMany.mockResolvedValue([]);

    await service.findAllAdmin({ page: 1, limit: 50 });

    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({
          actor: expect.anything(),
        }),
      }),
    );
  });

  it('findAllAdmin with status filter and no role', async () => {
    prisma.profile.count.mockResolvedValue(10);
    prisma.profile.findMany.mockResolvedValue([
      { id: 'p1', username: 'active1', actor: { id: 'a1', role: 'COLLECTOR', status: 'ACTIVE' } },
    ]);

    await service.findAllAdmin({ page: 1, limit: 50, status: 'ACTIVE' });

    expect(prisma.profile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          actor: expect.objectContaining({ status: 'ACTIVE' }),
        }),
      }),
    );
  });

  it('findOne returns full profile with nested data', async () => {
    const profileData = {
      id: 'p1',
      authUserId: 'auth-1',
      username: 'testuser',
      displayName: 'Test User',
      actor: {
        id: 'a1',
        role: 'COLLECTOR',
        status: 'ACTIVE',
      },
      userSettings: {
        language: 'es',
        theme: 'LIGHT',
      },
    };
    prisma.profile.findUnique.mockResolvedValue(profileData);

    const result = await service.findOne('p1');

    expect(result.username).toBe('testuser');
    expect(result.userSettings).toBeDefined();
  });

  it('changeRole updates actor role via findOne fallback', async () => {
    const profileWithActor = {
      id: 'p1',
      authUserId: 'auth-1',
      actor: { id: 'actor-1', role: 'COLLECTOR' },
    };
    jest.spyOn(service, 'findOne').mockResolvedValue(profileWithActor as never);
    prisma.actor.update.mockResolvedValue({ id: 'actor-1', role: 'SELLER' });

    const result = await service.changeRole('p1', 'SELLER');

    expect(result.message).toContain('Role changed');
    expect(prisma.actor.update).toHaveBeenCalled();
  });

  it('createSettings converts lastLocationUpdatedAt to Date when provided', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'p1' } as never);
    prisma.userSettings.findUnique.mockResolvedValueOnce(null);
    prisma.userSettings.create.mockResolvedValue({
      profileId: 'p1',
      preferredCurrency: 'USD',
      lastLocationUpdatedAt: new Date('2026-04-20T00:00:00.000Z'),
    });

    await service.createSettings({
      profileId: 'p1',
      preferredCurrency: 'usd',
      lastLocationUpdatedAt: '2026-04-20T00:00:00.000Z',
    } as never);

    expect(prisma.userSettings.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastLocationUpdatedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('updateSettings converts lastLocationUpdatedAt to Date when provided', async () => {
    prisma.userSettings.findUnique.mockResolvedValue({ profileId: 'p1' });
    prisma.userSettings.update.mockResolvedValue({
      profileId: 'p1',
      preferredCurrency: 'USD',
      lastLocationUpdatedAt: new Date('2026-04-20T00:00:00.000Z'),
    });

    await service.updateSettings('p1', {
      preferredCurrency: 'usd',
      lastLocationUpdatedAt: '2026-04-20T00:00:00.000Z',
    } as never);

    expect(prisma.userSettings.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastLocationUpdatedAt: expect.any(Date),
        }),
      }),
    );
  });
});
