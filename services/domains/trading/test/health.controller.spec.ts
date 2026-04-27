import { HealthController } from '../src/health.controller';

describe('HealthController', () => {
  it('returns healthy payload with service marker', () => {
    const controller = new HealthController();

    const result = controller.check();

    expect(result).toEqual(
      expect.objectContaining({
        status: 'ok',
        service: 'trading',
      }),
    );
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });
});
