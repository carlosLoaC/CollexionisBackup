import { MetricsController } from './metrics.controller';

describe('MetricsController', () => {
  it('returns Prometheus metrics for content service', () => {
    const controller = new MetricsController();

    const metrics = controller.getMetrics();

    expect(metrics).toContain('content_uptime_seconds');
    expect(metrics).toContain('content_memory_usage_bytes');
    expect(metrics).toContain('content_memory_total_bytes');
  });
});