import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import type {
  BillingChargeTokensResponse,
  BillingCheckoutSession,
  BillingCreateCheckoutRequest,
  BillingCurrentSubscription,
  BillingPlanInfo,
  BillingPortalRequest,
  BillingProvisionActorResponse,
  BillingTokenBalance,
  BillingTokenTransaction,
  SubscriptionStatus,
  SubscriptionPlan,
} from '@collexionis/lib';
import { PrismaService } from './prisma.service';
import { SettingsService } from './settings/settings.service';

type Plan = 'starter' | 'pro' | 'enterprise';
type Country = 'CO' | 'MX' | 'BR' | 'AR' | 'CL';
type Rail = 'wallet_bundle' | 'direct_charge';

const DEFAULT_SUBSCRIPTION_PLAN: SubscriptionPlan = 'FREE';

function getPlanConfig(plan: SubscriptionPlan): BillingPlanInfo['config'] {
  // Source of truth: services/domains/billing/policies/token-pricing.v2.json
  // (entitlements block). Kept here as plain constants so the BFF response
  // remains synchronous; recalibrations must update BOTH places in lockstep.
  switch (plan) {
    case 'PLUS':
      return {
        wishlistSlotsLimit: 250,
        monthlyTokenGrant: 500,
        advisorEnabled: true,
        agentEnabled: false,
        amountMonthlyUSD: 4.99,
      };
    case 'PRO':
      return {
        wishlistSlotsLimit: 1000,
        monthlyTokenGrant: 1500,
        advisorEnabled: true,
        agentEnabled: true,
        amountMonthlyUSD: 9.99,
      };
    case 'FREE':
    default:
      // FREE without pioneer achievement: 0 monthly grant.
      // PIONEER achievement grants a one-time 2000 tk via EconomyService.
      return {
        wishlistSlotsLimit: 50,
        monthlyTokenGrant: 0,
        advisorEnabled: false,
        agentEnabled: false,
        amountMonthlyUSD: 0,
      };
  }
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private readonly plans = {
    starter: {
      monthlyPriceUsd: 0,
      platformFeeBps: 950,
      features: ['core-tracking', 'community-support', 'wallet-bundle-ready'],
    },
    pro: {
      monthlyPriceUsd: 19,
      platformFeeBps: 800,
      features: ['core-tracking', 'priority-support', 'advanced-analytics', 'wallet-bundle-ready'],
    },
    enterprise: {
      monthlyPriceUsd: 49,
      platformFeeBps: 650,
      features: ['core-tracking', 'priority-support', 'sso', 'audit-trail', 'custom-rails'],
    },
  } as const;

  private quotesCounter = 0;
  private commissionEstimatesCounter = 0;
  private lastQuoteNetMarginUsd = 0;

  private readonly defaultCopByPlan: Record<'PLUS' | 'PRO', number> = {
    PLUS: 20_000,
    PRO: 40_000,
  };

  private normalizeActorId(actorId: string): string {
    const normalizedActorId = String(actorId || '').trim();
    if (!normalizedActorId) {
      throw new BadRequestException('actorId is required');
    }
    return normalizedActorId;
  }

  private mapEconomySubscriptionStatus(status?: string | null): SubscriptionStatus | null {
    switch (status) {
      case 'ACTIVE':
        return 'ACTIVE';
      case 'TRIALING':
        return 'TRIALING';
      case 'PAST_DUE':
        return 'PAST_DUE';
      case 'CANCELED':
        return 'CANCELED';
      case 'EXPIRED':
        return 'UNPAID';
      default:
        return null;
    }
  }

  private mapPlanTierToSubscriptionPlan(tier?: string | null): SubscriptionPlan {
    if (tier === 'PLUS' || tier === 'PRO') return tier;
    return 'FREE';
  }

  private async resolveCheckoutAmountCop(
    plan: Exclude<SubscriptionPlan, 'FREE'>,
    interval: 'month' | 'year',
  ): Promise<number> {
    const runtimePriceMap = await this.settings.getJson<Record<'PLUS' | 'PRO', number>>(
      'billing.subscription_price_cop',
      this.defaultCopByPlan,
    );
    const monthly = runtimePriceMap[plan] ?? this.defaultCopByPlan[plan];
    if (interval === 'year') {
      // Annual checkout currently applies one month equivalent x12.
      return monthly * 12;
    }
    return monthly;
  }

  private normalizePublicUrl(urlValue: string, field: string): string {
    const normalized = String(urlValue || '').trim();
    if (!normalized) throw new BadRequestException(`${field} is required`);
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'https:') {
        throw new BadRequestException(`${field} must be https`);
      }
      return parsed.toString();
    } catch {
      throw new BadRequestException(`${field} is invalid`);
    }
  }

  private buildWompiCheckoutUrl(input: {
    amountCopCents: number;
    reference: string;
    redirectUrl: string;
  }): string {
    const publicKey = String(process.env.WOMPI_PUBLIC_KEY || '').trim();
    if (!publicKey) {
      throw new InternalServerErrorException('WOMPI_PUBLIC_KEY is required');
    }

    const baseUrl = String(process.env.WOMPI_CHECKOUT_URL || 'https://checkout.wompi.co/p/').trim();
    const query = new URLSearchParams({
      'public-key': publicKey,
      currency: 'COP',
      'amount-in-cents': String(input.amountCopCents),
      reference: input.reference,
      'redirect-url': input.redirectUrl,
    });

    const integritySecret = String(process.env.WOMPI_INTEGRITY_SECRET || '').trim();
    if (integritySecret) {
      const raw = `${input.reference}${input.amountCopCents}COP${integritySecret}`;
      const signature = crypto.createHash('sha256').update(raw).digest('hex');
      query.set('signature:integrity', signature);
    }

    return `${baseUrl}?${query.toString()}`;
  }

  async getPlanInfo(actorId: string): Promise<BillingPlanInfo> {
    const normalizedActorId = this.normalizeActorId(actorId);
    const [subscription, actor] = await Promise.all([
      this.prisma.economySubscription.findFirst({
        where: {
          AuthUserId: normalizedActorId,
          Status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] },
        },
        orderBy: { CreatedAt: 'desc' },
        select: {
          Status: true,
          CurrentCycleEnd: true,
          Plan: { select: { Tier: true } },
        },
      }),
      this.prisma.actor.findUnique({
        where: { id: normalizedActorId },
        select: { wishlistSlotsLimit: true, wishlistSlotsUsed: true },
      }),
    ]);

    const subscriptionPlan = this.mapPlanTierToSubscriptionPlan(subscription?.Plan?.Tier);
    const mappedStatus = this.mapEconomySubscriptionStatus(subscription?.Status);
    const config = getPlanConfig(subscriptionPlan);

    return {
      subscriptionPlan,
      subscriptionStatus: mappedStatus,
      trialEndsAt: null,
      subscriptionEndsAt: subscription?.CurrentCycleEnd?.toISOString() ?? null,
      stripeCustomerId: null,
      wishlistSlotsLimit: actor?.wishlistSlotsLimit ?? config.wishlistSlotsLimit,
      wishlistSlotsUsed: actor?.wishlistSlotsUsed ?? 0,
      isInTrial: mappedStatus === 'TRIALING',
      config,
    };
  }

  async getCurrentSubscription(actorId: string): Promise<BillingCurrentSubscription> {
    const normalizedActorId = this.normalizeActorId(actorId);
    const planInfo = await this.getPlanInfo(normalizedActorId);
    return {
      actorId: normalizedActorId,
      plan: planInfo.subscriptionPlan,
      status: planInfo.subscriptionStatus ?? 'ACTIVE',
      trialEndsAt: planInfo.trialEndsAt,
      currentPeriodEnd: planInfo.subscriptionEndsAt,
      cancelAtPeriodEnd: false,
    };
  }

  async getTokenBalance(actorId: string): Promise<BillingTokenBalance> {
    const normalizedActorId = this.normalizeActorId(actorId);
    const latest = await this.prisma.economyTokenLedger.findFirst({
      where: { AuthUserId: normalizedActorId },
      orderBy: { CreatedAt: 'desc' },
      select: { BalanceAfter: true },
    });
    return {
      actorId: normalizedActorId,
      balance: latest?.BalanceAfter ?? 0,
    };
  }

  async getTokenHistory(actorId: string): Promise<BillingTokenTransaction[]> {
    const normalizedActorId = this.normalizeActorId(actorId);
    const rows = await this.prisma.economyTokenLedger.findMany({
      where: { AuthUserId: normalizedActorId },
      orderBy: { CreatedAt: 'desc' },
      take: 200,
      select: {
        Id: true,
        Reason: true,
        Delta: true,
        BalanceAfter: true,
        Operation: true,
        CreatedAt: true,
      },
    });

    return rows.map((row) => ({
      id: row.Id,
      actorId: normalizedActorId,
      kind: row.Reason,
      delta: row.Delta,
      balanceAfter: row.BalanceAfter,
      description: row.Operation || null,
      createdAt: row.CreatedAt.toISOString(),
    }));
  }

  async chargeTokens(actorId: string, input: { kind: string; referenceId?: string; description?: string }): Promise<BillingChargeTokensResponse> {
    const normalizedActorId = this.normalizeActorId(actorId);
    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.economyTokenLedger.findFirst({
        where: { AuthUserId: normalizedActorId },
        orderBy: { CreatedAt: 'desc' },
        select: { BalanceAfter: true },
      });
      const balanceBefore = latest?.BalanceAfter ?? 0;
      const delta = -1;
      const balanceAfter = balanceBefore + delta;

      if (balanceAfter < 0) {
        throw new BadRequestException('Insufficient tokens');
      }

      await tx.economyTokenLedger.create({
        data: {
          AuthUserId: normalizedActorId,
          Delta: delta,
          BalanceAfter: balanceAfter,
          Reason: 'ADJUSTMENT_MANUAL',
          Operation: input.description ?? `legacy.${input.kind}`,
          PricingVersion: 'legacy-billing-bridge',
          Metadata: {
            kind: input.kind,
            referenceId: input.referenceId ?? null,
            bridge: 'billing.chargeTokens',
          },
        },
      });

      return { balanceAfter };
    });
  }

  async provisionNewActor(actorId: string, profileId: string): Promise<BillingProvisionActorResponse> {
    const normalizedActorId = this.normalizeActorId(actorId);
    return {
      actorId: normalizedActorId,
      profileId,
      success: true,
    };
  }

  async createCheckoutSession(
    actorId: string,
    input: BillingCreateCheckoutRequest,
  ): Promise<BillingCheckoutSession> {
    const normalizedActorId = this.normalizeActorId(actorId);
    if (input.plan !== 'PLUS' && input.plan !== 'PRO') {
      throw new BadRequestException('Only PLUS and PRO are purchasable in checkout');
    }

    const successUrl = this.normalizePublicUrl(input.successUrl, 'successUrl');
    const cancelUrl = this.normalizePublicUrl(input.cancelUrl, 'cancelUrl');
    const amountCop = await this.resolveCheckoutAmountCop(input.plan, input.interval);
    const amountCopCents = amountCop * 100;
    const idempotencyKey = crypto.randomUUID();
    const reference = `COLX-${input.plan}-${Date.now()}`;

    await this.prisma.paymentIntent.create({
      data: {
        AuthUserId: normalizedActorId,
        Provider: 'WOMPI',
        Method: null,
        Status: 'PENDING',
        AmountCopCents: BigInt(amountCopCents),
        IdempotencyKey: idempotencyKey,
        Purpose: input.plan === 'PLUS' ? 'SUBSCRIPTION_PLUS' : 'SUBSCRIPTION_PRO',
        PurposeRefId: null,
        ProviderReference: reference,
        RedirectUrl: successUrl,
        RawRequest: {
          plan: input.plan,
          interval: input.interval,
          successUrl,
          cancelUrl,
        },
      },
    });

    return {
      url: this.buildWompiCheckoutUrl({
        amountCopCents,
        reference,
        redirectUrl: successUrl,
      }),
    };
  }

  async createBillingPortalSession(input: BillingPortalRequest): Promise<{ url: string }> {
    const returnUrl = this.normalizePublicUrl(input.returnUrl, 'returnUrl');
    return { url: returnUrl };
  }

  getPlans() {
    return {
      status: 'ok',
      plans: this.plans,
      generatedAt: new Date().toISOString(),
    };
  }

  getQuote(input: {
    plan?: Plan;
    country?: Country;
    seats?: number;
    months?: number;
    avgTicketUsd?: number;
    estimatedTransactions?: number;
  }) {
    const plan: Plan = input.plan ?? 'starter';
    const country: Country = input.country ?? 'CO';
    const seats = Math.max(1, Number(input.seats || 1));
    const months = Math.max(1, Number(input.months || 1));
    const avgTicketUsd = Math.max(0.1, Number(input.avgTicketUsd || 1.2));
    const estimatedTransactions = Math.max(0, Number(input.estimatedTransactions || 0));

    const planData = this.plans[plan];
    const subscriptionSubtotalUsd = Number((planData.monthlyPriceUsd * seats * months).toFixed(2));

    const recommendedRail: Rail = avgTicketUsd < 2 ? 'wallet_bundle' : 'direct_charge';
    const processingFeeRate = recommendedRail === 'wallet_bundle' ? 0.018 : 0.035;
    const fixedFeeUsd = recommendedRail === 'wallet_bundle' ? 0.03 : 0.3;
    const platformFeeRate = planData.platformFeeBps / 10_000;

    const gmvUsd = Number((avgTicketUsd * estimatedTransactions).toFixed(2));
    const platformFeesUsd = Number((gmvUsd * platformFeeRate).toFixed(2));
    const processorCostsUsd = Number((gmvUsd * processingFeeRate + estimatedTransactions * fixedFeeUsd).toFixed(2));
    const projectedNetMarginUsd = Number((platformFeesUsd - processorCostsUsd).toFixed(2));

    this.quotesCounter += 1;
    this.lastQuoteNetMarginUsd = projectedNetMarginUsd;

    return {
      status: 'ok',
      quote: {
        plan,
        country,
        seats,
        months,
        avgTicketUsd,
        estimatedTransactions,
        subscriptionSubtotalUsd,
        projectedGmvUsd: gmvUsd,
        pricing: {
          monthlyPriceUsd: planData.monthlyPriceUsd,
          platformFeeBps: planData.platformFeeBps,
          processingFeeRate,
          fixedFeeUsd,
        },
        recommendation: {
          rail: recommendedRail,
          reason:
            recommendedRail === 'wallet_bundle'
              ? 'Low-ticket catalog items benefit from bundled wallet top-ups to protect margin'
              : 'Average ticket supports direct charge without severe margin erosion',
        },
        economics: {
          projectedPlatformFeesUsd: platformFeesUsd,
          projectedProcessorCostsUsd: processorCostsUsd,
          projectedNetMarginUsd,
        },
      },
      generatedAt: new Date().toISOString(),
    };
  }

  estimateCommission(input: {
    subtotalUsd: number;
    plan?: Plan;
    rail?: Rail;
  }) {
    const subtotalUsd = Number(input.subtotalUsd || 0);
    const plan: Plan = input.plan ?? 'starter';
    const rail: Rail = input.rail ?? 'direct_charge';

    const platformFeeBps = this.plans[plan].platformFeeBps;
    const platformFeeUsd = Number(((subtotalUsd * platformFeeBps) / 10_000).toFixed(2));
    const processingFeeRate = rail === 'wallet_bundle' ? 0.018 : 0.035;
    const fixedFeeUsd = rail === 'wallet_bundle' ? 0.03 : 0.3;
    const processingCostUsd = Number((subtotalUsd * processingFeeRate + fixedFeeUsd).toFixed(2));
    const netCommissionUsd = Number((platformFeeUsd - processingCostUsd).toFixed(2));

    this.commissionEstimatesCounter += 1;

    return {
      status: 'ok',
      estimate: {
        subtotalUsd,
        plan,
        rail,
        platformFeeBps,
        platformFeeUsd,
        processingCostUsd,
        netCommissionUsd,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  getRuntimeCounters() {
    return {
      quotes: this.quotesCounter,
      commissionEstimates: this.commissionEstimatesCounter,
      lastQuoteNetMarginUsd: this.lastQuoteNetMarginUsd,
    };
  }
}
