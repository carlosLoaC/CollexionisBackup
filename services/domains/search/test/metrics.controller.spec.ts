import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns prometheus-like metrics text', () => {
    const controller = new MetricsController();

    const text = controller.getMetrics();

    expect(text).toContain('search_uptime_seconds');
    expect(text).toContain('search_memory_usage_bytes');
    expect(text).toContain('search_memory_total_bytes');
  });
});
