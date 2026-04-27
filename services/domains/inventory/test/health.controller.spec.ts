import { HealthController } from '../src/health.controller';

describe('HealthController', () => {
  it('returns healthy payload with timestamp', () => {
    const controller = new HealthController();

    const result = controller.health();

    expect(result).toEqual(
      expect.objectContaining({
        status: 'ok',
      }),
    );
    expect(typeof result.timestamp).toBe('string');
  });
});
