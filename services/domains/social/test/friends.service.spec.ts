/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { FriendshipStatus } from '@collexionis/lib/prisma-client';
import { FriendsService } from '../src/friends/friends.service';

describe('FriendsService', () => {
  let service: FriendsService;
  let prismaServiceMock: Record<string, any>;
  let rateLimiterMock: Record<string, any>;

  beforeEach(() => {
    prismaServiceMock = {
      friendship: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      follow: {
        findMany: jest.fn(),
        count: jest.fn(),
        upsert: jest.fn(),
        delete: jest.fn(),
      },
    };

    rateLimiterMock = {
      checkFriendRequest: jest.fn(),
      checkBlock: jest.fn(),
      checkFollow: jest.fn(),
    };

    service = new FriendsService(prismaServiceMock as any, rateLimiterMock as any);
  });

  describe('sendRequest', () => {
    it('should send friend request when not already connected', async () => {
      const fromActorId = 'actor-1';
      const toActorId = 'actor-2';

      prismaServiceMock.friendship.findFirst.mockResolvedValue(null);
      prismaServiceMock.friendship.create.mockResolvedValue({
        Id: 'fr-1',
        FromUserId: fromActorId,
        ToUserId: toActorId,
        Status: FriendshipStatus.PENDING,
      });

      const result = await service.sendRequest(fromActorId, toActorId);

      expect(prismaServiceMock.friendship.create).toHaveBeenCalledWith({
        data: { FromUserId: fromActorId, ToUserId: toActorId },
      });
      expect(result.Status).toBe(FriendshipStatus.PENDING);
    });

    it('should reject friend request to self', async () => {
      const actorId = 'actor-1';

      await expect(service.sendRequest(actorId, actorId)).rejects.toThrow(BadRequestException);
    });

    it('should throw when already connected and blocked', async () => {
      const fromActorId = 'actor-1';
      const toActorId = 'actor-2';

      prismaServiceMock.friendship.findFirst.mockResolvedValue({
        Id: 'fr-1',
        Status: FriendshipStatus.BLOCKED,
      });

      await expect(service.sendRequest(fromActorId, toActorId)).rejects.toThrow(ConflictException);
    });

    it('should allow resend after rejection', async () => {
      const fromActorId = 'actor-1';
      const toActorId = 'actor-2';

      prismaServiceMock.friendship.findFirst.mockResolvedValue({
        Id: 'fr-1',
        Status: FriendshipStatus.REJECTED,
      });

      prismaServiceMock.friendship.update.mockResolvedValue({
        Id: 'fr-1',
        Status: FriendshipStatus.PENDING,
      });

      const result = await service.sendRequest(fromActorId, toActorId);

      expect(prismaServiceMock.friendship.update).toHaveBeenCalledWith({
        where: { Id: 'fr-1' },
        data: { Status: FriendshipStatus.PENDING, FromUserId: fromActorId, ToUserId: toActorId },
      });
      expect(result.Status).toBe(FriendshipStatus.PENDING);
    });
  });

  describe('respondToRequest', () => {
    it('should accept friend request', async () => {
      const requestId = 'fr-1';
      const actorId = 'actor-2';

      prismaServiceMock.friendship.findUnique.mockResolvedValue({
        Id: requestId,
        ToUserId: actorId,
        Status: FriendshipStatus.PENDING,
      });

      prismaServiceMock.friendship.update.mockResolvedValue({
        Status: FriendshipStatus.ACCEPTED,
      });

      const result = await service.respondToRequest(requestId, actorId, 'ACCEPTED');

      expect(prismaServiceMock.friendship.update).toHaveBeenCalledWith({
        where: { Id: requestId },
        data: { Status: FriendshipStatus.ACCEPTED },
      });
      expect(result.Status).toBe(FriendshipStatus.ACCEPTED);
    });

    it('should reject if not recipient', async () => {
      const requestId = 'fr-1';
      const actorId = 'actor-wrong';

      prismaServiceMock.friendship.findUnique.mockResolvedValue({
        Id: requestId,
        ToUserId: 'actor-2',
        Status: FriendshipStatus.PENDING,
      });

      await expect(service.respondToRequest(requestId, actorId, 'ACCEPTED')).rejects.toThrow(BadRequestException);
    });
  });

  describe('blockUser', () => {
    it('should block user', async () => {
      const fromActorId = 'actor-1';
      const toActorId = 'actor-2';

      prismaServiceMock.friendship.findFirst.mockResolvedValue(null);
      prismaServiceMock.friendship.create.mockResolvedValue({
        Status: FriendshipStatus.BLOCKED,
      });

      const result = await service.blockUser(fromActorId, toActorId);

      expect(result.Status).toBe(FriendshipStatus.BLOCKED);
    });
  });

  describe('follow', () => {
    it('should follow user (upsert)', async () => {
      const followerActorId = 'actor-1';
      const followingActorId = 'actor-2';

      prismaServiceMock.follow.upsert.mockResolvedValue({
        followerActorId,
        followingActorId,
      });

      await service.follow(followerActorId, followingActorId);

      expect(prismaServiceMock.follow.upsert).toHaveBeenCalledWith({
        where: { followerActorId_followingActorId: { followerActorId, followingActorId } },
        create: { followerActorId, followingActorId },
        update: {},
      });
    });

    it('should reject following self', async () => {
      const actorId = 'actor-1';

      await expect(service.follow(actorId, actorId)).rejects.toThrow(BadRequestException);
    });
  });
});
