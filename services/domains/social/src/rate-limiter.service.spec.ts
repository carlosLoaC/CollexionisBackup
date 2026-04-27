import { HttpException } from '@nestjs/common';
import { RateLimiterService } from './rate-limiter.service';

const limitMock = jest.fn();
const slidingWindowMock = jest.fn(() => 'window-config');
const ratelimitCtorMock = jest.fn();
const redisCtorMock = jest.fn();

jest.mock('@upstash/redis', () => ({
  Redis: function Redis(this: unknown, options: unknown) {
    redisCtorMock(options);
  },
}));

jest.mock('@upstash/ratelimit', () => ({
  Ratelimit: Object.assign(
    function Ratelimit(this: unknown, options: unknown) {
      ratelimitCtorMock(options);
      return { limit: limitMock };
    },
    {
      slidingWindow: (points: number, window: string) => (slidingWindowMock as any)(points, window),
    },
  ),
}));

describe('RateLimiterService', () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    limitMock.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
  });

  afterEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  });

  it('fails open when upstash is not configured', async () => {
    const service = new RateLimiterService();

    await expect(service.checkLimit('actor-1', 'follow', { points: 2, windowMs: 1000 })).resolves.toBeUndefined();
    expect(redisCtorMock).not.toHaveBeenCalled();
  });

  it('uses distributed limiter and throws 429 when over limit', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    limitMock.mockResolvedValueOnce({ success: false, reset: Date.now() + 20_000 });

    const service = new RateLimiterService();

    await expect(service.checkLimit('actor-2', 'comment', { points: 1, windowMs: 1000 })).rejects.toBeInstanceOf(HttpException);
    expect(redisCtorMock).toHaveBeenCalledTimes(1);
    expect(ratelimitCtorMock).toHaveBeenCalledTimes(1);
    expect(slidingWindowMock).toHaveBeenCalledWith(1, '1000ms');
  });

  it('fails open when limiter backend throws unknown error', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    limitMock.mockRejectedValueOnce(new Error('backend-down'));

    const service = new RateLimiterService();

    await expect(service.checkLimit('actor-3', 'like', { points: 3, windowMs: 1000 })).resolves.toBeUndefined();
  });

  it('delegates helper methods to checkLimit with expected configs', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';

    const service = new RateLimiterService();
    const checkSpy = jest.spyOn(service, 'checkLimit').mockResolvedValue(undefined);

    await service.checkFriendRequest('a1');
    await service.checkFollow('a1');
    await service.checkLike('a1');
    await service.checkComment('a1');
    await service.checkClanJoin('a1');
    await service.checkBlock('a1');

    expect(checkSpy).toHaveBeenNthCalledWith(1, 'a1', 'friend_request', { points: 5, windowMs: 60 * 1000 });
    expect(checkSpy).toHaveBeenNthCalledWith(2, 'a1', 'follow', { points: 10, windowMs: 60 * 1000 });
    expect(checkSpy).toHaveBeenNthCalledWith(3, 'a1', 'like', { points: 20, windowMs: 60 * 1000 });
    expect(checkSpy).toHaveBeenNthCalledWith(4, 'a1', 'comment', { points: 10, windowMs: 60 * 1000 });
    expect(checkSpy).toHaveBeenNthCalledWith(5, 'a1', 'clan_join', { points: 3, windowMs: 60 * 1000 });
    expect(checkSpy).toHaveBeenNthCalledWith(6, 'a1', 'block', { points: 5, windowMs: 60 * 1000 });
  });
});
