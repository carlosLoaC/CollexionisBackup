import { MetricsController } from '../src/metrics.controller';

describe('MetricsController', () => {
  it('returns runtime metrics payload', () => {
    const controller = new MetricsController();

    const result = controller.metrics();

    expect(result).toEqual(
      expect.objectContaining({
        uptime: expect.any(Number),
        timestamp: expect.any(String),
        memory: expect.objectContaining({
          heapUsed: expect.any(Number),
          heapTotal: expect.any(Number),
          rss: expect.any(Number),
          external: expect.any(Number),
        }),
      }),
    );
  });
});
