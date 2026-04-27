import { describe, expect, it } from '@jest/globals';
import { MetricsController } from './metrics.controller';

describe('NotificationsMetricsController', () => {
  it('returns prometheus metrics text', () => {
    const controller = new MetricsController();
    const metrics = controller.metrics();

    expect(metrics).toContain('service_uptime_seconds');
    expect(metrics).toContain('nodejs_heap_used_bytes');
    expect(metrics).toContain('notifications');
  });
});
