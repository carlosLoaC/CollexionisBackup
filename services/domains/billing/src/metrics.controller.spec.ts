import { MetricsController } from './metrics.controller';

describe('MetricsController (billing)', () => {
  it('returns prometheus-like metrics payload', () => {
    const controller = new MetricsController({
      getRuntimeCounters: () => ({ quotes: 2, commissionEstimates: 1, lastQuoteNetMarginUsd: 4.5 }),
    } as any);

    const result = controller.getMetrics();
    expect(result).toContain('billing_uptime_seconds');
    expect(result).toContain('billing_quotes_total 2');
  });
});
