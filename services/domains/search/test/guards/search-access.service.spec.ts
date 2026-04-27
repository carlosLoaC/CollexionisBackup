import { UnauthorizedException } from '@nestjs/common';
import { SearchAccessService } from '../../src/guards/search-access.service';

describe('SearchAccessService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function createServiceWithTokens(tokens?: {
    serviceSecret?: string;
    serviceTokenInternal?: string;
    systemApiKey?: string;
  }) {
    process.env.SERVICE_SECRET = tokens?.serviceSecret;
    process.env.SERVICE_TOKEN_INTERNAL = tokens?.serviceTokenInternal;
    process.env.SYSTEM_API_KEY = tokens?.systemApiKey;
    return new SearchAccessService();
  }

  it('authorizes with valid x-system-key', () => {
    const token = 'a'.repeat(32);
    const service = createServiceWithTokens({ systemApiKey: token });

    expect(() =>
      service.assertAuthorized({
        'x-system-key': token,
      }),
    ).not.toThrow();
  });

  it('authorizes with valid x-system-api-key', () => {
    const token = 'b'.repeat(32);
    const service = createServiceWithTokens({ serviceSecret: token });

    expect(() =>
      service.assertAuthorized({
        'x-system-api-key': token,
      }),
    ).not.toThrow();
  });

  it('authorizes with valid x-service-token', () => {
    const token = 'c'.repeat(32);
    const service = createServiceWithTokens({ serviceTokenInternal: token });

    expect(() =>
      service.assertAuthorized({
        'x-service-token': token,
      }),
    ).not.toThrow();
  });

  it('authorizes user request with bearer token and actor header', () => {
    const service = createServiceWithTokens();

    expect(() =>
      service.assertAuthorized({
        authorization: 'Bearer user-jwt',
        'x-actor-id': 'actor-123',
      }),
    ).not.toThrow();
  });

  it('rejects request without valid internal token nor user context', () => {
    const service = createServiceWithTokens({ systemApiKey: 'd'.repeat(32) });

    expect(() =>
      service.assertAuthorized({
        'x-system-key': 'wrong-token',
      }),
    ).toThrow(UnauthorizedException);
  });
});
