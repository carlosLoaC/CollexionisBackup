import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns prometheus text with key metric names', () => {
    const controller = new MetricsController();

    const text = controller.getMetrics();

    expect(typeof text).toBe('string');
    expect(text).toContain('wiki_uptime_seconds');
    expect(text).toContain('wiki_memory_usage_bytes');
    expect(text).toContain('wiki_memory_total_bytes');
  });
});
