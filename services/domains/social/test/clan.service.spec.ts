/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClansService } from '../src/clans/clans.service';

describe('ClanService - Permission Guards & Visibility', () => {
  let service: ClansService;
  let prismaServiceMock: Record<string, any>;
  let rateLimiterMock: Record<string, any>;

  beforeEach(() => {
    prismaServiceMock = {
      clan: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      clanMember: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as any)(prismaServiceMock);
        }
        return Promise.resolve(arg);
      }),
    };

    rateLimiterMock = {
      checkClanJoin: jest.fn(),
    };

    service = new ClansService(prismaServiceMock as any, rateLimiterMock as any);
  });

  describe('createClan', () => {
    it('should create a public clan', async () => {
      const dto = {
        name: 'Collectors Guild',
        description: 'For serious collectors',
        imageUrl: 'https://example.com/logo.jpg',
        bannerUrl: undefined,
        isPublic: true,
      };
      const ownerActorId = 'actor-1';

      prismaServiceMock.clanMember.findUnique.mockResolvedValue(null);
      prismaServiceMock.clan.count.mockResolvedValue(0);

      prismaServiceMock.clan.create.mockResolvedValue({
        id: 'clan-1',
        ...dto,
        ownerActorId,
        createdAt: new Date(),
      });

      const result = await service.createClan(ownerActorId, dto);

      expect(prismaServiceMock.clan.create).toHaveBeenCalledWith({
        data: {
          ownerActorId,
          name: dto.name,
          slug: 'collectors-guild',
          description: dto.description,
          imageUrl: dto.imageUrl,
          bannerUrl: dto.bannerUrl,
          isPublic: true,
        },
      });
      expect(result.id).toBe('clan-1');
      expect(result.isPublic).toBe(true);
    });

    it('should create a private clan', async () => {
      const dto = {
        name: 'Elite Collectors',
        description: 'Invitation only',
        imageUrl: undefined,
        bannerUrl: undefined,
        isPublic: false,
      };
      const ownerActorId = 'actor-1';

      prismaServiceMock.clanMember.findUnique.mockResolvedValue(null);
      prismaServiceMock.clan.count.mockResolvedValue(0);

      prismaServiceMock.clan.create.mockResolvedValue({
        id: 'clan-2',
        ...dto,
        ownerActorId,
      });

      const result = await service.createClan(ownerActorId, dto);

      expect(result.isPublic).toBe(false);
    });
  });

  describe('getClanById - Visibility Guard', () => {
    it('should return public clan regardless of actorId', async () => {
      const clanId = 'clan-1';
      const mockClan = {
        id: clanId,
        name: 'Public Collectors',
        isPublic: true,
        creatorActorId: 'actor-2',
        members: [{ actorId: 'actor-2' }],
      };

      prismaServiceMock.clan.findUnique.mockResolvedValue(mockClan);

      // Without actorId (guest)
      const result1 = await service.getClanById(clanId);
      expect(result1.name).toBe('Public Collectors');

      // With actorId (member)
      const result2 = await service.getClanById(clanId, 'actor-3');
      expect(result2.name).toBe('Public Collectors');
    });

    it('should throw 403 if clan is private and actorId is not member', async () => {
      const clanId = 'clan-2';
      const actorId = 'actor-3'; // Not a member
      const mockClan = {
        id: clanId,
        name: 'Private Clan',
        isPublic: false,
        creatorActorId: 'actor-1',
        members: [{ actorId: 'actor-1' }],
      };

      prismaServiceMock.clan.findUnique.mockResolvedValue(mockClan);
      prismaServiceMock.clanMember.findFirst.mockResolvedValue(null); // Not a member

      await expect(service.getClanById(clanId, actorId)).rejects.toThrow(ForbiddenException);
    });

    it('should return private clan if actorId is member', async () => {
      const clanId = 'clan-2';
      const actorId = 'actor-1'; // Member
      const mockClan = {
        id: clanId,
        name: 'Private Clan',
        isPublic: false,
        creatorActorId: 'actor-1',
        members: [{ actorId: 'actor-1' }],
      };

      prismaServiceMock.clan.findUnique.mockResolvedValue(mockClan);
      prismaServiceMock.clanMember.findFirst.mockResolvedValue({ actorId, clanId, role: 'MEMBER' }); // Is a member

      const result = await service.getClanById(clanId, actorId);
      expect(result.name).toBe('Private Clan');
    });

    it('should throw 404 if clan does not exist', async () => {
      prismaServiceMock.clan.findUnique.mockResolvedValue(null);

      await expect(service.getClanById('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('joinClan', () => {
    it('should allow actorId to join public clan', async () => {
      const clanId = 'clan-1';
      const actorId = 'actor-3';

      prismaServiceMock.clan.findUnique.mockResolvedValue({
        id: clanId,
        isPublic: true,
        membersCount: 5,
      });

      prismaServiceMock.clanMember.findFirst.mockResolvedValue(null); // Not already member

      prismaServiceMock.clanMember.create.mockResolvedValue({
        clanId,
        actorId,
        role: 'MEMBER',
        joinedAt: new Date(),
      });

      const result = await service.joinClan(clanId, actorId);

      expect(rateLimiterMock.checkClanJoin).toHaveBeenCalledWith(actorId);
      expect(result.clanId).toBe(clanId);
    });

    it('should throw 403 if trying to join private clan as non-member', async () => {
      const clanId = 'clan-2';
      const actorId = 'actor-3';

      prismaServiceMock.clan.findUnique.mockResolvedValue({
        id: clanId,
        isPublic: false,
      });

      await expect(service.joinClan(clanId, actorId)).rejects.toThrow(ForbiddenException);
    });

    it('should throw error if already a member', async () => {
      const clanId = 'clan-1';
      const actorId = 'actor-3';

      prismaServiceMock.clan.findUnique.mockResolvedValue({
        id: clanId,
        isPublic: true,
      });

      prismaServiceMock.clanMember.findUnique.mockResolvedValue({
        clanId,
        actorId,
      }); // Already a member

      await expect(service.joinClan(clanId, actorId)).rejects.toThrow(ConflictException);
    });
  });

  describe('leaveClan', () => {
    it('should allow member to leave clan', async () => {
      const clanId = 'clan-1';
      const actorId = 'actor-3';

      prismaServiceMock.clanMember.findUnique.mockResolvedValue({
        clanId,
        actorId,
        role: 'MEMBER',
      });

      prismaServiceMock.clanMember.delete.mockResolvedValue({ clanId, actorId });

      const result = await service.leaveClan(clanId, actorId);

      expect(result.success).toBe(true);
    });

    it('should throw if owner tries to leave (must disband)', async () => {
      const clanId = 'clan-1';
      const actorId = 'actor-1'; // Creator/Leader

      prismaServiceMock.clanMember.findUnique.mockResolvedValue({
        clanId,
        actorId,
        role: 'OWNER',
      });

      await expect(service.leaveClan(clanId, actorId)).rejects.toThrow(BadRequestException);
    });
  });

  describe('disbandClan', () => {
    it('should allow leader to disband clan', async () => {
      const clanId = 'clan-1';
      const creatorActorId = 'actor-1';

      prismaServiceMock.clan.findUnique.mockResolvedValue({
        id: clanId,
        ownerActorId: creatorActorId,
      });

      prismaServiceMock.clan.delete.mockResolvedValue({ id: clanId });

      const result = await service.disbandClan(clanId, creatorActorId);

      expect(result.success).toBe(true);
    });

    it('should throw 403 if non-leader tries to disband', async () => {
      const clanId = 'clan-1';

      prismaServiceMock.clan.findUnique.mockResolvedValue({
        id: clanId,
        ownerActorId: 'actor-1',
      });

      await expect(service.disbandClan(clanId, 'actor-3')).rejects.toThrow(ForbiddenException);
    });
  });
});
