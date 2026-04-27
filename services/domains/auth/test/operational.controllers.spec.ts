import { HealthController } from '../src/health.controller';
import { MetricsController } from '../src/metrics.controller';

describe('Operational Controllers', () => {
  it('health endpoint returns expected shape', () => {
    const controller = new HealthController();
    const result = controller.check();
    expect(result).toEqual(expect.objectContaining({ status: 'ok', service: 'auth' }));
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });

  it('metrics endpoint returns prometheus-like text', () => {
    const controller = new MetricsController();
    const output = controller.getMetrics();

    expect(output).toContain('auth_uptime_seconds');
    expect(output).toContain('auth_memory_usage_bytes');
    expect(output).toContain('auth_memory_total_bytes');
  });
});
