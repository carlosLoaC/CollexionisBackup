import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  EconomyAchievementCode,
  EconomyPlan,
  EconomyTokenLedgerReason,
  Prisma,
} from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import {
  type PricingBreakdown,
  type ScarcityInputs,
  computeTokenCost,
} from './scarcity-calculator';
import { getTokenPricingPolicy } from './token-pricing.policy';

export interface RecordConsumptionInput {
  authUserId: string;
  operation: string;
  reason: Extract<
    EconomyTokenLedgerReason,
    | 'CONSUMPTION_ADVISOR_MATCH'
    | 'CONSUMPTION_AGENT_MATCH'
    | 'CONSUMPTION_MARKETPLACE_LIST'
  >;
  scarcity: ScarcityInputs;
  metadata?: Record<string, unknown>;
}

export interface GrantTokensInput {
  authUserId: string;
  tokens: number;
  reason: Extract<
    EconomyTokenLedgerReason,
    'GRANT_MONTHLY' | 'GRANT_ACHIEVEMENT' | 'GRANT_ONBOARDING' | 'ADJUSTMENT_MANUAL'
  >;
  operation: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class EconomyService {
  private readonly logger = new Logger(EconomyService.name);

  constructor(private readonly prisma: PrismaService) {}

  getPolicy() {
    return getTokenPricingPolicy();
  }

  async listPlans(): Promise<EconomyPlan[]> {
    return this.prisma.economyPlan.findMany({
      where: { isActive: true },
      orderBy: { tier: 'asc' },
    });
  }

  async getLedger(authUserId: string, limit = 50) {
    return this.prisma.economyTokenLedger.findMany({
      where: { authUserId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
    });
  }

  async getBalance(authUserId: string): Promise<number> {
    const latest = await this.prisma.economyTokenLedger.findFirst({
      where: { authUserId },
      orderBy: { createdAt: 'desc' },
      select: { balanceAfter: true },
    });
    return latest?.balanceAfter ?? 0;
  }

  /**
   * Records a token consumption with full auditable breakdown. Uses a
   * transaction so the balance read + ledger insert cannot race.
   */
  async recordConsumption(input: RecordConsumptionInput): Promise<{
    ledgerId: string;
    balanceAfter: number;
    breakdown: PricingBreakdown;
  }> {
    const policy = getTokenPricingPolicy();
    const breakdown = computeTokenCost(input.scarcity, policy);
    const tokensDelta = -Math.abs(breakdown.aiTokensConsumed);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const latest = await tx.economyTokenLedger.findFirst({
          where: { authUserId: input.authUserId },
          orderBy: { createdAt: 'desc' },
          select: { balanceAfter: true },
        });
        const balanceBefore = latest?.balanceAfter ?? 0;
        const balanceAfter = balanceBefore + tokensDelta;

        const row = await tx.economyTokenLedger.create({
          data: {
            authUserId: input.authUserId,
            delta: tokensDelta,
            balanceAfter,
            reason: input.reason,
            operation: input.operation,
            baseCostUsd: breakdown.baseCostUsd as unknown as Prisma.Decimal,
            finalCostUsd: breakdown.finalCostUsd as unknown as Prisma.Decimal,
            rarityScore: breakdown.rarityScore,
            supplyRatio: breakdown.supplyRatio,
            visibilityRatio: breakdown.visibilityRatio,
            multipliers: {
              scarcity: breakdown.scarcityMultiplier,
              marketFriction: breakdown.marketFrictionMultiplier,
              margin: breakdown.marginMultiplier,
            } as Prisma.InputJsonValue,
            pricingVersion: breakdown.pricingVersion,
            metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
          },
          select: { id: true, balanceAfter: true },
        });

        return { ledgerId: row.id, balanceAfter: row.balanceAfter, breakdown };
      });
    } catch (err) {
      this.logger.error(
        `recordConsumption failed for user=${input.authUserId} op=${input.operation}`,
        err as Error,
      );
      throw new InternalServerErrorException('Failed to record token consumption');
    }
  }

  async grantTokens(input: GrantTokensInput): Promise<{ ledgerId: string; balanceAfter: number }> {
    if (!Number.isFinite(input.tokens) || input.tokens === 0) {
      throw new InternalServerErrorException('tokens must be a non-zero finite number');
    }
    const delta = input.reason === 'ADJUSTMENT_MANUAL' ? Math.trunc(input.tokens) : Math.abs(Math.trunc(input.tokens));

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { authUserId: input.authUserId },
        orderBy: { createdAt: 'desc' },
        select: { balanceAfter: true },
      });
      const balanceBefore = latest?.balanceAfter ?? 0;
      const balanceAfter = balanceBefore + delta;
      const row = await tx.economyTokenLedger.create({
        data: {
          authUserId: input.authUserId,
          delta,
          balanceAfter,
          reason: input.reason,
          operation: input.operation,
          pricingVersion: getTokenPricingPolicy().version,
          metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        },
        select: { id: true, balanceAfter: true },
      });
      return { ledgerId: row.id, balanceAfter: row.balanceAfter };
    });
  }

  /**
   * Records an achievement unlock idempotently. During beta `tokensGranted`
   * is stored but the ledger entry is intentionally deferred — it will be
   * paid out retroactively once the economy is open. Pass
   * `grantNow=true` to also produce a ledger entry immediately.
   */
  async creditAchievement(params: {
    authUserId: string;
    code: EconomyAchievementCode;
    points?: number;
    tokensGranted?: number;
    grantNow?: boolean;
    metadata?: Record<string, unknown>;
  }): Promise<{ unlockId: string; alreadyUnlocked: boolean; ledgerId: string | null }> {
    const existing = await this.prisma.economyAchievementUnlock.findUnique({
      where: { authUserId_code: { authUserId: params.authUserId, code: params.code } },
      select: { id: true },
    });
    if (existing) {
      return { unlockId: existing.id, alreadyUnlocked: true, ledgerId: null };
    }

    const unlock = await this.prisma.economyAchievementUnlock.create({
      data: {
        authUserId: params.authUserId,
        code: params.code,
        points: params.points ?? 0,
        tokensGranted: params.tokensGranted ?? null,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    let ledgerId: string | null = null;
    if (params.grantNow && params.tokensGranted && params.tokensGranted > 0) {
      const entry = await this.grantTokens({
        authUserId: params.authUserId,
        tokens: params.tokensGranted,
        reason: 'GRANT_ACHIEVEMENT',
        operation: `achievement.${params.code}`,
        metadata: { unlockId: unlock.id },
      });
      ledgerId = entry.ledgerId;
    }

    return { unlockId: unlock.id, alreadyUnlocked: false, ledgerId };
  }

  async getPlanByTier(tier: EconomyPlan['tier']): Promise<EconomyPlan> {
    const plan = await this.prisma.economyPlan.findUnique({ where: { tier } });
    if (!plan) throw new NotFoundException(`Plan tier=${tier} not found`);
    return plan;
  }
}
