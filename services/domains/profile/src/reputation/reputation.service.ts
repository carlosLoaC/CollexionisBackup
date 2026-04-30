import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Reputation } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

export interface UpdateReputationDto {
  trustScore?: number;
  badges?: string[];
  reason?: string;
}

@Injectable()
export class ReputationService {
  constructor(private readonly prisma: PrismaService) {}

  async getReputation(actorId: string): Promise<Reputation | null> {
    await this.assertActorExists(actorId);
    return this.prisma.reputation.findUnique({
      where: { UserId: actorId },
    });
  }

  async updateReputation(actorId: string, dto: UpdateReputationDto): Promise<Reputation> {
    await this.assertActorExists(actorId);

    return this.prisma.$transaction(async (tx) => {
      const current = await this.findOrCreateReputation(tx, actorId);
      const nextTrustScore = this.normalizeTrustScore(dto.trustScore ?? current.TrustScore);
      const nextBadges = dto.badges ?? current.Badges;
      const delta = nextTrustScore - current.TrustScore;

      const updated = await tx.reputation.update({
        where: { UserId: actorId },
        data: {
          TrustScore: nextTrustScore,
          Badges: nextBadges,
        },
      });

      await this.syncActorSnapshot(tx, actorId, updated, {
        delta,
        source: 'profile.reputation.manual-update',
        reason: dto.reason || 'Manual reputation update',
      });

      return updated;
    });
  }

  async incrementTrustScore(actorId: string, amount: number, reason?: string): Promise<Reputation> {
    await this.assertActorExists(actorId);

    return this.prisma.$transaction(async (tx) => {
      const current = await this.findOrCreateReputation(tx, actorId);
      const nextTrustScore = this.normalizeTrustScore(current.TrustScore + amount);
      const delta = nextTrustScore - current.TrustScore;

      const updated = await tx.reputation.update({
        where: { UserId: actorId },
        data: { TrustScore: nextTrustScore },
      });

      await this.syncActorSnapshot(tx, actorId, updated, {
        delta,
        source: amount >= 0 ? 'profile.reputation.increment' : 'profile.reputation.decrement',
        reason: reason || `Trust score adjusted by ${amount}`,
      });

      return updated;
    });
  }

  async recordCompletedTransaction(actorId: string): Promise<Reputation> {
    await this.assertActorExists(actorId);

    return this.prisma.$transaction(async (tx) => {
      const current = await this.findOrCreateReputation(tx, actorId);
      const newCount = current.TotalTransactions + 1;
      const trustBonus = newCount % 10 === 0 ? 5 : 0;

      const updated = await tx.reputation.update({
        where: { UserId: actorId },
        data: {
          TotalTransactions: newCount,
          CompletedOffers: current.CompletedOffers + 1,
          TrustScore: this.normalizeTrustScore(current.TrustScore + trustBonus),
          Badges: this.updateBadges(current.Badges, newCount),
        },
      });

      await this.syncActorSnapshot(tx, actorId, updated, {
        delta: updated.TrustScore - current.TrustScore,
        source: 'profile.reputation.transaction-completed',
        reason: 'Completed transaction recorded',
      });

      return updated;
    });
  }

  async recordCancelledOffer(actorId: string): Promise<Reputation> {
    await this.assertActorExists(actorId);

    return this.prisma.$transaction(async (tx) => {
      const current = await this.findOrCreateReputation(tx, actorId);
      const penalty = current.CancelledOffers > 5 ? 2 : 1;
      const nextTrustScore = this.normalizeTrustScore(current.TrustScore - penalty);

      const updated = await tx.reputation.update({
        where: { UserId: actorId },
        data: {
          CancelledOffers: current.CancelledOffers + 1,
          TrustScore: nextTrustScore,
        },
      });

      await this.syncActorSnapshot(tx, actorId, updated, {
        delta: nextTrustScore - current.TrustScore,
        source: 'profile.reputation.offer-cancelled',
        reason: 'Cancelled offer recorded',
      });

      return updated;
    });
  }

  async getReputationStats(actorId: string) {
    await this.assertActorExists(actorId);

    const [reputation, reviewCount, averageRating] = await Promise.all([
      this.prisma.reputation.findUnique({ where: { UserId: actorId } }),
      this.prisma.review.count({ where: { ToUserId: actorId } }),
      this.calculateAverageRating(actorId),
    ]);

    return {
      reputation,
      reviewCount,
      averageRating,
    };
  }

  async getLeaderboard(limit = 10) {
    const take = Math.max(1, Math.min(100, Number(limit) || 10));
    const rows = await this.prisma.reputation.findMany({
      orderBy: [{ TrustScore: 'desc' }, { TotalTransactions: 'desc' }, { UpdatedAt: 'desc' }],
      take,
    });

    return this.attachActorSummaries(rows);
  }

  async getActorsWithBadge(badge: string) {
    const normalizedBadge = String(badge || '').trim();
    if (!normalizedBadge) {
      return [];
    }

    const rows = await this.prisma.reputation.findMany({
      where: { Badges: { has: normalizedBadge } },
      orderBy: [{ TrustScore: 'desc' }, { TotalTransactions: 'desc' }],
      take: 100,
    });

    return this.attachActorSummaries(rows);
  }

  private async calculateAverageRating(actorId: string): Promise<number> {
    const result = await this.prisma.review.aggregate({
      where: { ToUserId: actorId },
      _avg: {
        Rating: true,
      },
    });

    return result._avg?.Rating || 0;
  }

  private async assertActorExists(actorId: string) {
    const actor = await this.prisma.actor.findUnique({
      where: { id: actorId },
      select: { id: true },
    });

    if (!actor) {
      throw new NotFoundException('Actor not found');
    }
  }

  private async findOrCreateReputation(tx: Prisma.TransactionClient, actorId: string): Promise<Reputation> {
    const existing = await tx.reputation.findUnique({
      where: { UserId: actorId },
    });

    if (existing) {
      return existing;
    }

    return tx.reputation.create({
      data: {
        UserId: actorId,
        TrustScore: 50,
        Badges: [],
      },
    });
  }

  private async syncActorSnapshot(
    tx: Prisma.TransactionClient,
    actorId: string,
    reputation: Reputation,
    event?: { delta: number; source: string; reason?: string },
  ) {
    await tx.actor.update({
      where: { id: actorId },
      data: {
        reputationScore: reputation.TrustScore,
        trustLevel: this.toTrustLevel(reputation.TrustScore),
      },
    });

    if (event && event.delta !== 0) {
      await tx.actorReputationEvent.create({
        data: {
          actorId,
          source: event.source,
          delta: event.delta,
          reason: event.reason,
        },
      });
    }
  }

  private async attachActorSummaries(rows: Reputation[]) {
    if (rows.length === 0) {
      return [];
    }

    const actors = await this.prisma.actor.findMany({
      where: { id: { in: rows.map((row) => row.UserId) } },
      include: {
        profile: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        organization: {
          select: {
            id: true,
            publicName: true,
            logoUrl: true,
          },
        },
      },
    });

    const actorMap = new Map(actors.map((actor) => [actor.id, actor]));

    return rows.map((row) => ({
      ...row,
      actor: actorMap.get(row.UserId) || null,
    }));
  }

  private updateBadges(currentBadges: string[], transactionCount: number): string[] {
    const nextBadges = [...currentBadges];

    if (transactionCount >= 10 && !nextBadges.includes('VERIFIED')) {
      nextBadges.push('VERIFIED');
    }

    if (transactionCount >= 50 && !nextBadges.includes('TOP_TRADER')) {
      nextBadges.push('TOP_TRADER');
    }

    if (transactionCount >= 100 && !nextBadges.includes('FAIR_DEALER')) {
      nextBadges.push('FAIR_DEALER');
    }

    return nextBadges;
  }

  private normalizeTrustScore(score: number): number {
    return Math.min(100, Math.max(0, Math.round(Number(score) || 0)));
  }

  private toTrustLevel(score: number): number {
    if (score >= 90) return 5;
    if (score >= 75) return 4;
    if (score >= 60) return 3;
    if (score >= 40) return 2;
    return 1;
  }
}
