import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ServiceAuthGuard } from './service-auth.guard';

const makeContext = (headers: Record<string, string>): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext);

describe('ServiceAuthGuard', () => {
  const originalSystemApiKey = process.env.SYSTEM_API_KEY;
  const originalServiceToken = process.env.SERVICE_TOKEN_INTERNAL;

  afterEach(() => {
    process.env.SYSTEM_API_KEY = originalSystemApiKey;
    process.env.SERVICE_TOKEN_INTERNAL = originalServiceToken;
  });

  it('throws when no expected credentials are configured', () => {
    delete process.env.SYSTEM_API_KEY;
    delete process.env.SERVICE_TOKEN_INTERNAL;
    const guard = new ServiceAuthGuard();

    expect(() => guard.canActivate(makeContext({}))).toThrow('At least one internal auth secret must be configured');
  });

  it('throws unauthorized when no credential header is provided', () => {
    process.env.SYSTEM_API_KEY = 'sys-secret';
    delete process.env.SERVICE_TOKEN_INTERNAL;
    const guard = new ServiceAuthGuard();

    expect(() => guard.canActivate(makeContext({}))).toThrow(UnauthorizedException);
  });

  it('throws forbidden when provided credential does not match', () => {
    process.env.SYSTEM_API_KEY = 'sys-secret';
    delete process.env.SERVICE_TOKEN_INTERNAL;
    const guard = new ServiceAuthGuard();

    expect(() => guard.canActivate(makeContext({ 'x-system-key': 'wrong' }))).toThrow(ForbiddenException);
  });

  it('accepts valid x-system-key and x-service-token credentials', () => {
    process.env.SYSTEM_API_KEY = 'sys-secret';
    process.env.SERVICE_TOKEN_INTERNAL = 'svc-secret';
    const guard = new ServiceAuthGuard();

    expect(guard.canActivate(makeContext({ 'x-system-key': 'sys-secret' }))).toBe(true);
    expect(guard.canActivate(makeContext({ 'x-service-token': 'svc-secret' }))).toBe(true);
  });
});
