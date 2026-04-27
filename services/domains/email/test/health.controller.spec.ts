import { HealthController } from '../src/health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(() => {
    controller = new HealthController();
  });

  it('returns healthy status', () => {
    const result = controller.getHealth();
    expect(result.status).toBe('ok');
    expect(typeof result.timestamp).toBe('string');
  });

  it('returns liveness status', () => {
    const result = controller.getLiveness();
    expect(result.status).toBe('alive');
    expect(typeof result.timestamp).toBe('string');
  });

  it('returns readiness status', () => {
    const result = controller.getReadiness();
    expect(result.status).toBe('ready');
    expect(typeof result.timestamp).toBe('string');
  });
});
