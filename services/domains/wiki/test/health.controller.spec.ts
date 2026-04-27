import { HealthController } from '../src/health.controller';

describe('HealthController', () => {
  it('returns health payload with service metadata', () => {
    const controller = new HealthController();

    const result = controller.check();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('wiki');
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });
});
