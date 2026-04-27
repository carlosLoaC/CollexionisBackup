import { MetricsController } from './metrics.controller';

describe('MetricsController (ads)', () => {
  it('returns prometheus-like metrics payload', () => {
    const controller = new MetricsController({
      getRuntimeCounters: () => ({ impressions: 1, clicks: 1, conversions: 0, ctr: 1 }),
    } as any);

    const result = controller.getMetrics();
    expect(result).toContain('ads_uptime_seconds');
    expect(result).toContain('ads_impressions_total 1');
  });
});
