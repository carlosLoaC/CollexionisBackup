import { describe, expect, it } from '@jest/globals';
import { HealthController } from './health.controller';

describe('NotificationsHealthController', () => {
  it('returns healthy payload', () => {
    const controller = new HealthController();
    const result = controller.health();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('notifications');
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });
});
