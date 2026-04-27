import { MetricsController } from './metrics.controller';

describe('MetricsController', () => {
  it('returns Prometheus metrics for social service', () => {
    const controller = new MetricsController();

    const metrics = controller.getMetrics();

    expect(metrics).toContain('social_uptime_seconds');
    expect(metrics).toContain('social_memory_usage_bytes');
    expect(metrics).toContain('social_memory_total_bytes');
  });
});