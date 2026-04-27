import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns prometheus-formatted metrics text', () => {
    const controller = new MetricsController();

    const metrics = controller.getMetrics();

    expect(typeof metrics).toBe('string');
    expect(metrics).toContain('profile_uptime_seconds');
    expect(metrics).toContain('profile_memory_usage_bytes');
    expect(metrics).toContain('profile_memory_total_bytes');
  });
});
