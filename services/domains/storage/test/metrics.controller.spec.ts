import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns runtime metrics payload', () => {
    const controller = new MetricsController();

    const result = controller.metrics();

    expect(result.service).toBe('storage');
    expect(typeof result.uptime).toBe('number');
    expect(result.memory).toBeDefined();
    expect(typeof result.memory.heapUsed).toBe('number');
  });
});
