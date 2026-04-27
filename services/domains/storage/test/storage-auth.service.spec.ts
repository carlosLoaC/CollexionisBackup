import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { StorageAuthService } from '../src/storage-auth.service';

function buildJwt(payload: Record<string, unknown>, secret: string) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

describe('StorageAuthService', () => {
  const envBackup = {
    SERVICE_SECRET: process.env.SERVICE_SECRET,
    SERVICE_TOKEN_INTERNAL: process.env.SERVICE_TOKEN_INTERNAL,
    SYSTEM_API_KEY: process.env.SYSTEM_API_KEY,
    SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET,
  };

  afterEach(() => {
    process.env.SERVICE_SECRET = envBackup.SERVICE_SECRET;
    process.env.SERVICE_TOKEN_INTERNAL = envBackup.SERVICE_TOKEN_INTERNAL;
    process.env.SYSTEM_API_KEY = envBackup.SYSTEM_API_KEY;
    process.env.SUPABASE_JWT_SECRET = envBackup.SUPABASE_JWT_SECRET;
  });

  it('rejects unauthenticated requests when no internal tokens are configured', () => {
    delete process.env.SERVICE_SECRET;
    delete process.env.SERVICE_TOKEN_INTERNAL;
    delete process.env.SYSTEM_API_KEY;

    const service = new StorageAuthService();
    expect(() => service.assertAuthorized({})).toThrow(UnauthorizedException);
    expect(service.getInternalAuthSummary()).toContain('disabled');
  });

  it('authorizes jwt identity when no internal tokens are configured and signature is valid', () => {
    delete process.env.SERVICE_SECRET;
    delete process.env.SERVICE_TOKEN_INTERNAL;
    delete process.env.SYSTEM_API_KEY;
    process.env.SUPABASE_JWT_SECRET = 'jwt-secret';

    const service = new StorageAuthService();
    const bearer = buildJwt({ sub: 'auth-user-1' }, 'jwt-secret');

    expect(() =>
      service.assertAuthorized({
        authorization: `Bearer ${bearer}`,
      }),
    ).not.toThrow();
  });

  it('rejects jwt identity when signature is invalid', () => {
    delete process.env.SERVICE_SECRET;
    delete process.env.SERVICE_TOKEN_INTERNAL;
    delete process.env.SYSTEM_API_KEY;
    process.env.SUPABASE_JWT_SECRET = 'jwt-secret';

    const service = new StorageAuthService();
    const bearer = buildJwt({ sub: 'auth-user-1' }, 'wrong-secret');

    expect(() =>
      service.assertAuthorized({
        authorization: `Bearer ${bearer}`,
      }),
    ).toThrow(UnauthorizedException);
  });

  it('rejects jwt identity when jwt secret is not configured', () => {
    delete process.env.SERVICE_SECRET;
    delete process.env.SERVICE_TOKEN_INTERNAL;
    delete process.env.SYSTEM_API_KEY;
    delete process.env.SUPABASE_JWT_SECRET;

    const service = new StorageAuthService();
    const bearer = buildJwt({ sub: 'auth-user-1' }, 'jwt-secret');

    expect(() =>
      service.assertAuthorized({
        authorization: `Bearer ${bearer}`,
      }),
    ).toThrow(UnauthorizedException);
  });

  it('authorizes with configured x-system-key token', () => {
    process.env.SYSTEM_API_KEY = 'this-is-a-very-strong-system-key-123456';
    const service = new StorageAuthService();

    expect(() =>
      service.assertAuthorized({
        'x-system-key': 'this-is-a-very-strong-system-key-123456',
      }),
    ).not.toThrow();
  });

  it('authorizes with syntactically valid bearer jwt containing auth identity claims', () => {
    process.env.SYSTEM_API_KEY = 'this-is-a-very-strong-system-key-123456';
    process.env.SUPABASE_JWT_SECRET = 'jwt-secret';
    const service = new StorageAuthService();
    const bearer = buildJwt({ sub: 'auth-user-1' }, 'jwt-secret');

    expect(() =>
      service.assertAuthorized({
        authorization: `Bearer ${bearer}`,
      }),
    ).not.toThrow();
  });

  it('rejects invalid credentials when tokens are configured', () => {
    process.env.SYSTEM_API_KEY = 'this-is-a-very-strong-system-key-123456';
    const service = new StorageAuthService();

    expect(() =>
      service.assertAuthorized({
        'x-system-key': 'bad-token',
      }),
    ).toThrow(UnauthorizedException);
  });
});
