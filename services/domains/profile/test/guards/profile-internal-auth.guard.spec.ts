import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ProfileInternalAuthService } from '../../src/profile-internal-auth.service';
import { ProfileInternalAuthGuard } from '../../src/guards/profile-internal-auth.guard';

describe('ProfileInternalAuthGuard', () => {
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

  it('accepts Authorization Bearer when valid', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(guard.canActivate(mockContext({ authorization: 'Bearer system-secret' }))).toBe(true);
    });
  });

  it('accepts SERVICE_TOKEN_INTERNAL via Authorization Bearer', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(guard.canActivate(mockContext({ authorization: 'Bearer system-secret' }))).toBe(true);
    });
  });

  it('accepts configured service token through Authorization Bearer', () => {
    withEnv({ SYSTEM_API_KEY: undefined, SERVICE_TOKEN_INTERNAL: 'svc-token', SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(guard.canActivate(mockContext({ authorization: 'Bearer svc-token' }))).toBe(true);
    });
  });

  it('rejects when no internal token is configured', () => {
    withEnv({ SYSTEM_API_KEY: undefined, SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(() => guard.canActivate(mockContext({ authorization: 'Bearer anything' }))).toThrow(UnauthorizedException);
    });
  });

  it('rejects invalid token', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(() => guard.canActivate(mockContext({ authorization: 'Bearer wrong-secret' }))).toThrow(UnauthorizedException);
    });
  });

  it('rejects missing or malformed Authorization headers', () => {
    withEnv({ SYSTEM_API_KEY: 'system-secret', SERVICE_TOKEN_INTERNAL: undefined, SERVICE_SECRET: undefined }, () => {
      const guard = new ProfileInternalAuthGuard(new ProfileInternalAuthService());
      expect(() => guard.canActivate(mockContext({}))).toThrow(UnauthorizedException);
      expect(() => guard.canActivate(mockContext({ authorization: 'system-secret' }))).toThrow(UnauthorizedException);
    });
  });
});
