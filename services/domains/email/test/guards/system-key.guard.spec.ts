import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { EmailInternalAuthService } from '../../src/email-internal-auth.service';
import { EmailInternalAuthGuard } from '../../src/guards/email-internal-auth.guard';

describe('EmailInternalAuthGuard', () => {
  const withEnv = (env: Record<string, string | undefined>, run: () => void) => {
    const previous = {
      SYSTEM_API_KEY: process.env.SYSTEM_API_KEY,
      SERVICE_TOKEN_INTERNAL: process.env.SERVICE_TOKEN_INTERNAL,
      SERVICE_SECRET: process.env.SERVICE_SECRET,
    };

    process.env.SYSTEM_API_KEY = env.SYSTEM_API_KEY;
    process.env.SERVICE_TOKEN_INTERNAL = env.SERVICE_TOKEN_INTERNAL;
    process.env.SERVICE_SECRET = env.SERVICE_SECRET;

    try {
      run();
    } finally {
      process.env.SYSTEM_API_KEY = previous.SYSTEM_API_KEY;
      process.env.SERVICE_TOKEN_INTERNAL = previous.SERVICE_TOKEN_INTERNAL;
      process.env.SERVICE_SECRET = previous.SERVICE_SECRET;
    }
  };

  const mockContext = (headers: Record<string, string | string[] | undefined>) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers }),
      }),
    }) as ExecutionContext;

  it('accepts x-system-key when valid', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new EmailInternalAuthGuard(new EmailInternalAuthService());
      expect(guard.canActivate(mockContext({ 'x-system-key': 'system-secret' }))).toBe(true);
    });
  });

  it('accepts x-system-api-key when valid', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new EmailInternalAuthGuard(new EmailInternalAuthService());
      expect(guard.canActivate(mockContext({ 'x-system-api-key': 'system-secret' }))).toBe(true);
    });
  });

  it('accepts x-service-token when valid', () => {
    withEnv({ SYSTEM_API_KEY: undefined, SERVICE_TOKEN_INTERNAL: 'svc-token', SERVICE_SECRET: undefined }, () => {
      const guard = new EmailInternalAuthGuard(new EmailInternalAuthService());
      expect(guard.canActivate(mockContext({ 'x-service-token': 'svc-token' }))).toBe(true);
    });
  });

  it('rejects when no internal token is configured', () => {
    withEnv({ SYSTEM_API_KEY: undefined, SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new EmailInternalAuthGuard(new EmailInternalAuthService());
      expect(() => guard.canActivate(mockContext({ 'x-system-key': 'anything' }))).toThrow(UnauthorizedException);
    });
  });

  it('rejects invalid token', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new EmailInternalAuthGuard(new EmailInternalAuthService());
      expect(() => guard.canActivate(mockContext({ 'x-system-key': 'wrong-secret' }))).toThrow(UnauthorizedException);
    });
  });
});
