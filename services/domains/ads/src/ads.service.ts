import { Injectable } from '@nestjs/common';

type Surface = 'feed' | 'detail' | 'home';
type Country = 'CO' | 'MX' | 'BR' | 'AR' | 'CL';

type RuntimeEvent = {
  type: 'impression' | 'click' | 'conversion';
  campaignId: string;
  placementId?: string;
  actorId?: string;
  conversionValueUsd?: number;
  at: number;
};

@Injectable()
export class AdsService {
  private readonly runtimeEvents: RuntimeEvent[] = [];

  previewCampaign(input: {
    surface?: Surface;
    country?: Country;
    slots?: number;
    budgetUsd?: number;
  }) {
    const surface = input.surface ?? 'feed';
    const country = input.country ?? 'CO';
    const slots = Number(input.slots || 3);
    const budgetUsd = Number(input.budgetUsd || 120);

    const baseCpmByCountry: Record<Country, number> = {
      CO: 1.9,
      MX: 2.1,
      BR: 2.4,
      AR: 1.8,
      CL: 2.2,
    };

    const baselineCpm = baseCpmByCountry[country];
    const slotBudgetUsd = Number((budgetUsd / slots).toFixed(2));

    return {
      status: 'ok',
      surface,
      country,
      budgetUsd,
      slots,
      placements: Array.from({ length: slots }, (_, idx) => {
        const slot = idx + 1;
        const qualityWeight = Number((1 + (slots - idx) * 0.08).toFixed(2));
        const suggestedBidUsd = Number(((slotBudgetUsd / 1000) * baselineCpm * qualityWeight).toFixed(4));

        return {
          slot,
          placementId: `${surface}-${country}-slot-${slot}`,
          inventoryClass: slot <= 2 ? 'premium' : 'standard',
          suggestedBidUsd,
          maxImpressionsEstimate: Math.floor((slotBudgetUsd / Math.max(suggestedBidUsd, 0.01)) * 1000),
        };
      }),
      generatedAt: new Date().toISOString(),
    };
  }

  trackImpression(actorId: string, input: { campaignId: string; placementId: string }) {
    this.runtimeEvents.push({
      type: 'impression',
      actorId,
      campaignId: input.campaignId,
      placementId: input.placementId,
      at: Date.now(),
    });

    return {
      status: 'ok',
      tracked: 'impression',
      campaignId: input.campaignId,
      placementId: input.placementId,
      actorId,
      trackedAt: new Date().toISOString(),
    };
  }

  trackClick(actorId: string, input: { campaignId: string; placementId: string; bidUsd?: number }) {
    this.runtimeEvents.push({
      type: 'click',
      actorId,
      campaignId: input.campaignId,
      placementId: input.placementId,
      at: Date.now(),
    });

    return {
      status: 'ok',
      tracked: 'click',
      campaignId: input.campaignId,
      placementId: input.placementId,
      actorId,
      bidUsd: input.bidUsd ?? null,
      trackedAt: new Date().toISOString(),
    };
  }

  trackConversion(input: { campaignId: string; conversionValueUsd: number; goal?: string }) {
    this.runtimeEvents.push({
      type: 'conversion',
      campaignId: input.campaignId,
      conversionValueUsd: input.conversionValueUsd,
      at: Date.now(),
    });

    return {
      status: 'ok',
      tracked: 'conversion',
      campaignId: input.campaignId,
      conversionValueUsd: input.conversionValueUsd,
      goal: input.goal ?? 'unknown',
      trackedAt: new Date().toISOString(),
    };
  }

  getPerformanceSummary(campaignId?: string, windowMinutes?: number) {
    const minutes = Number.isFinite(windowMinutes as number) && Number(windowMinutes) > 0
      ? Number(windowMinutes)
      : 60;
    const windowMs = minutes * 60_000;
    const cutoff = Date.now() - windowMs;

    const rows = this.runtimeEvents.filter((event) => {
      if (event.at < cutoff) return false;
      if (campaignId && event.campaignId !== campaignId) return false;
      return true;
    });

    const impressions = rows.filter((event) => event.type === 'impression').length;
    const clicks = rows.filter((event) => event.type === 'click').length;
    const conversions = rows.filter((event) => event.type === 'conversion').length;
    const conversionValueUsd = rows
      .filter((event) => event.type === 'conversion')
      .reduce((acc, event) => acc + Number(event.conversionValueUsd || 0), 0);

    const ctr = impressions > 0 ? clicks / impressions : 0;
    const cvr = clicks > 0 ? conversions / clicks : 0;

    return {
      status: 'ok',
      campaignId: campaignId || 'all',
      windowMinutes: minutes,
      totals: {
        impressions,
        clicks,
        conversions,
        conversionValueUsd: Number(conversionValueUsd.toFixed(2)),
      },
      ratios: {
        ctr: Number(ctr.toFixed(4)),
        cvr: Number(cvr.toFixed(4)),
      },
      generatedAt: new Date().toISOString(),
    };
  }

  getRuntimeCounters() {
    const impressions = this.runtimeEvents.filter((event) => event.type === 'impression').length;
    const clicks = this.runtimeEvents.filter((event) => event.type === 'click').length;
    const conversions = this.runtimeEvents.filter((event) => event.type === 'conversion').length;
    return {
      impressions,
      clicks,
      conversions,
      ctr: impressions > 0 ? Number((clicks / impressions).toFixed(6)) : 0,
    };
  }
}
