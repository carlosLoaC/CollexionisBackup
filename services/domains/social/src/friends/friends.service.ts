import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FriendshipStatus } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  // ─── Friend Requests ────────────────────────────────────────────────────────

  async sendRequest(fromActorId: string, toActorId: string) {
    await this.rateLimiter.checkFriendRequest(fromActorId);
    if (fromActorId === toActorId) {
      throw new BadRequestException('Cannot send friend request to yourself');
    }
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { FromUserId: fromActorId, ToUserId: toActorId },
          { FromUserId: toActorId, ToUserId: fromActorId },
        ],
      },
    });
    if (existing) {
      if (existing.Status === FriendshipStatus.BLOCKED) {
        throw new ConflictException('This relationship is blocked');
      }
      if (existing.Status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('Already friends');
      }
      if (existing.Status === FriendshipStatus.PENDING) {
        throw new ConflictException('Friend request already pending');
      }
      // REJECTED — allow resend
      return this.prisma.friendship.update({
        where: { Id: existing.Id },
        data: { Status: FriendshipStatus.PENDING, FromUserId: fromActorId, ToUserId: toActorId },
      });
    }
    return this.prisma.friendship.create({
      data: { FromUserId: fromActorId, ToUserId: toActorId },
    });
  }

  async respondToRequest(id: string, actorId: string, status: 'ACCEPTED' | 'REJECTED') {
    const request = await this.prisma.friendship.findUnique({ where: { Id: id } });
    if (!request) throw new NotFoundException('Friend request not found');
    if (request.ToUserId !== actorId) throw new BadRequestException('Cannot respond to this request');
    if (request.Status !== FriendshipStatus.PENDING) {
      throw new BadRequestException('Request is no longer pending');
    }
    return this.prisma.friendship.update({
      where: { Id: id },
      data: { Status: status as FriendshipStatus },
    });
  }

  async blockUser(fromActorId: string, toActorId: string) {
    await this.rateLimiter.checkBlock(fromActorId);
    if (fromActorId === toActorId) {
      throw new BadRequestException('Cannot block yourself');
    }
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { FromUserId: fromActorId, ToUserId: toActorId },
          { FromUserId: toActorId, ToUserId: fromActorId },
        ],
      },
    });
    if (existing) {
      return this.prisma.friendship.update({
        where: { Id: existing.Id },
        data: { Status: FriendshipStatus.BLOCKED, FromUserId: fromActorId, ToUserId: toActorId },
      });
    }
    return this.prisma.friendship.create({
      data: { FromUserId: fromActorId, ToUserId: toActorId, Status: FriendshipStatus.BLOCKED },
    });
  }

  async removeFriend(id: string, actorId: string) {
    const friendship = await this.prisma.friendship.findUnique({ where: { Id: id } });
    if (!friendship) throw new NotFoundException('Friendship not found');
    if (friendship.FromUserId !== actorId && friendship.ToUserId !== actorId) {
      throw new BadRequestException('Cannot remove this friendship');
    }
    await this.prisma.friendship.delete({ where: { Id: id } });
    return { success: true };
  }

  async listFriends(actorId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const friendships = await this.prisma.friendship.findMany({
      where: {
        Status: FriendshipStatus.ACCEPTED,
        OR: [{ FromUserId: actorId }, { ToUserId: actorId }],
      },
      skip,
      take: limit,
      orderBy: { UpdatedAt: 'desc' },
    });
    if (friendships.length === 0) return [];
    const otherIds = Array.from(
      new Set(friendships.map((f) => (f.FromUserId === actorId ? f.ToUserId : f.FromUserId))),
    );
    const actors = await this.prisma.actor.findMany({
      where: { id: { in: otherIds } },
      select: { id: true, nickname: true, profile: { select: { displayName: true, avatarUrl: true } } },
    });
    const byId = new Map(actors.map((a) => [a.id, a]));
    return friendships.map((f) => {
      const otherId = f.FromUserId === actorId ? f.ToUserId : f.FromUserId;
      const a = byId.get(otherId);
      return {
        friendshipId: f.Id,
        actorId: otherId,
        nickname: a?.nickname ?? null,
        displayName: a?.profile?.displayName ?? a?.nickname ?? null,
        avatarUrl: a?.profile?.avatarUrl ?? null,
        since: f.UpdatedAt,
      };
    });
  }

  async listPendingReceived(actorId: string) {
    return this.prisma.friendship.findMany({
      where: { ToUserId: actorId, Status: FriendshipStatus.PENDING },
      orderBy: { CreatedAt: 'desc' },
    });
  }

  async listPendingSent(actorId: string) {
    return this.prisma.friendship.findMany({
      where: { FromUserId: actorId, Status: FriendshipStatus.PENDING },
      orderBy: { CreatedAt: 'desc' },
    });
  }

  async getFriendshipStatus(actorId: string, targetActorId: string) {
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { FromUserId: actorId, ToUserId: targetActorId },
          { FromUserId: targetActorId, ToUserId: actorId },
        ],
      },
    });
    return { status: friendship?.Status ?? null, friendship: friendship ?? null };
  }

  // ─── Follow / Unfollow (unidirectional graph) ────────────────────────────────

  async follow(followerActorId: string, followingActorId: string) {
    await this.rateLimiter.checkFollow(followerActorId);
    if (followerActorId === followingActorId) {
      throw new BadRequestException('Cannot follow yourself');
    }
    return this.prisma.follow.upsert({
      where: { followerActorId_followingActorId: { followerActorId, followingActorId } },
      create: { followerActorId, followingActorId },
      update: {},
    });
  }

  async unfollow(followerActorId: string, followingActorId: string) {
    const existing = await this.prisma.follow.findUnique({
      where: { followerActorId_followingActorId: { followerActorId, followingActorId } },
    });
    if (!existing) throw new NotFoundException('Not following this user');
    await this.prisma.follow.delete({
      where: { followerActorId_followingActorId: { followerActorId, followingActorId } },
    });
    return { success: true };
  }

  async getFollowers(actorId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    return this.prisma.follow.findMany({
      where: { followingActorId: actorId },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFollowing(actorId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    return this.prisma.follow.findMany({
      where: { followerActorId: actorId },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
  }
}
