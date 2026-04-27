import { MetricsController } from './metrics.controller';

describe('MetricsController', () => {
  it('returns prometheus-formatted metrics text', () => {
    const controller = new MetricsController();

    const metrics = controller.getMetrics();

    expect(typeof metrics).toBe('string');
    expect(metrics).toContain('automatics_uptime_seconds');
    expect(metrics).toContain('automatics_memory_usage_bytes');
    expect(metrics).toContain('automatics_memory_total_bytes');
  });
});
