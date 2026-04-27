import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { FeedController } from './feed.controller';

describe('FeedController', () => {
  const makeController = () => {
    const feedService = {
      getComposedFeed: jest.fn().mockResolvedValue({ data: [], meta: {} }),
    };
    return {
      controller: new FeedController(feedService as any),
      feedService,
    };
  };

  const reqWithHeaders = (headers: Record<string, string> = {}): Request =>
    ({ headers } as unknown as Request);

  it('allows debugScores outside production', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';

    const { controller, feedService } = makeController();
    await controller.getComposedFeed(
      reqWithHeaders(),
      '1',
      '20',
      undefined,
      'MOBILE_HOME',
      undefined,
      'true',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    );

    expect(feedService.getComposedFeed).toHaveBeenCalledWith(
      expect.objectContaining({ debugScores: true }),
    );

    process.env.NODE_ENV = previousNodeEnv;
  });

  it('blocks debugScores in production without valid system key', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousSystemApiKey = process.env.SYSTEM_API_KEY;
    process.env.NODE_ENV = 'production';
    process.env.SYSTEM_API_KEY = 'x'.repeat(32);

    const { controller } = makeController();

    await expect(
      controller.getComposedFeed(
        reqWithHeaders(),
        '1',
        '20',
        undefined,
        'MOBILE_HOME',
        undefined,
        'true',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    process.env.NODE_ENV = previousNodeEnv;
    process.env.SYSTEM_API_KEY = previousSystemApiKey;
  });

  it('allows debugScores in production with valid system key', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousSystemApiKey = process.env.SYSTEM_API_KEY;
    process.env.NODE_ENV = 'production';
    process.env.SYSTEM_API_KEY = 'x'.repeat(32);

    const { controller, feedService } = makeController();
    await controller.getComposedFeed(
      reqWithHeaders({ 'x-system-key': 'x'.repeat(32) }),
      '1',
      '20',
      undefined,
      'MOBILE_HOME',
      undefined,
      'true',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    );

    expect(feedService.getComposedFeed).toHaveBeenCalledWith(
      expect.objectContaining({ debugScores: true }),
    );

    process.env.NODE_ENV = previousNodeEnv;
    process.env.SYSTEM_API_KEY = previousSystemApiKey;
  });
});
