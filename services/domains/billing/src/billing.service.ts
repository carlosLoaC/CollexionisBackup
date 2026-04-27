import { Injectable } from '@nestjs/common';

type Plan = 'starter' | 'pro' | 'enterprise';
type Country = 'CO' | 'MX' | 'BR' | 'AR' | 'CL';
type Rail = 'wallet_bundle' | 'direct_charge';

@Injectable()
export class BillingService {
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
