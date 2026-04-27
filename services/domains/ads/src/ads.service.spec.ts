import { AdsService } from './ads.service';

describe('AdsService', () => {
  let service: AdsService;

  beforeEach(() => {
    service = new AdsService();
  });

  it('generates placement preview with deterministic slots', () => {
    const result = service.previewCampaign({ surface: 'feed', country: 'CO', slots: 3, budgetUsd: 120 });

    expect(result.status).toBe('ok');
    expect(result.placements).toHaveLength(3);
    expect(result.placements[0]).toEqual(expect.objectContaining({ placementId: 'feed-CO-slot-1' }));
  });

  it('tracks impression/click/conversion and summarizes performance', () => {
    service.trackImpression('0d760834-60c5-4de5-b1fb-b371294a7f28', { campaignId: 'cmp-1', placementId: 'p-1' });
    service.trackClick('0d760834-60c5-4de5-b1fb-b371294a7f28', { campaignId: 'cmp-1', placementId: 'p-1' });
    service.trackConversion({ campaignId: 'cmp-1', conversionValueUsd: 12.5 });

    const summary = service.getPerformanceSummary('cmp-1', 60);
    expect(summary.totals.impressions).toBe(1);
    expect(summary.totals.clicks).toBe(1);
    expect(summary.totals.conversions).toBe(1);
    expect(summary.ratios.ctr).toBe(1);
  });
});
