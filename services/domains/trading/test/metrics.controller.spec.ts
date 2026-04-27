import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns prometheus-like metrics text', () => {
    const controller = new MetricsController();

    const text = controller.getMetrics();

    expect(text).toContain('trading_uptime_seconds');
    expect(text).toContain('trading_memory_usage_bytes');
    expect(text).toContain('trading_memory_total_bytes');
  });
});
