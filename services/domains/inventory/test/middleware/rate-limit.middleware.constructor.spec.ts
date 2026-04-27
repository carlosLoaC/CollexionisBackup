describe('RateLimitMiddleware constructor (isolated)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    process.env.NODE_ENV = 'production';
    delete process.env.JEST_WORKER_ID;
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token-123';
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.resetModules();
    jest.dontMock('@upstash/redis');
    jest.dontMock('@upstash/ratelimit');
  });

  it('throws when credentials are missing in production', () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const { RateLimitMiddleware } = require('../../src/middleware/rate-limit.middleware');

    expect(() => new RateLimitMiddleware()).toThrow(
      'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
    );
  });

  it('throws wrapped init error when upstash setup fails in production', () => {
    jest.doMock('@upstash/redis', () => ({
      Redis: class Redis {
        constructor() {
          throw new Error('redis boom');
        }
      },
    }));

    jest.doMock('@upstash/ratelimit', () => ({
      Ratelimit: class Ratelimit {
        static slidingWindow() {
          return {};
        }
      },
    }));

    const { RateLimitMiddleware } = require('../../src/middleware/rate-limit.middleware');

    expect(() => new RateLimitMiddleware()).toThrow(
      'Failed to initialize Upstash rate limiting: redis boom',
    );
  });
});
