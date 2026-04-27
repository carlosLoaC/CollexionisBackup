import { HealthController } from './health.controller';

describe('HealthController (billing)', () => {
  it('returns service health payload', () => {
    const controller = new HealthController();
    const result = controller.check();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('billing');
  });
});
