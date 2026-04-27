import { FeedService } from './feed.service';

describe('FeedService', () => {
  const makePrisma = () => ({
    post: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    systemPost: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  });

  it('returns actor-scoped system events and ranks targeted event above generic post', async () => {
    const prisma = makePrisma();
    const now = Date.now();

    prisma.post.findMany.mockResolvedValueOnce([
      {
        id: 'post-1',
        authorActorId: 'actor-user',
        title: 'General update',
        content: 'Post content',
        imageUrl: null,
        likesCount: 2,
        commentsCount: 0,
        createdAt: new Date(now - 60 * 60 * 1000),
      },
    ]);

    prisma.systemPost.findMany.mockResolvedValueOnce([
      {
        id: 'sp-1',
        templateKey: 'trading.first_trade_completed',
        templateData: {
          rankingSeedScore: 0.92,
          distributionBucket: 'relevance',
        },
        targetActorId: 'actor-42',
        title: 'Trade event',
        renderedBody: 'Targeted event body',
        imageUrl: null,
        createdAt: new Date(now - 15 * 60 * 1000),
      },
      {
        id: 'sp-2',
        templateKey: 'governance.wiki_entity_approved',
        templateData: {
          rankingSeedScore: 0.35,
          distributionBucket: 'adjacent',
        },
        targetActorId: null,
        title: 'Wiki update',
        renderedBody: 'Global event body',
        imageUrl: null,
        createdAt: new Date(now - 20 * 60 * 1000),
      },
    ]);

    const service = new FeedService(prisma as any);

    const result = await service.getComposedFeed({
      page: 1,
      limit: 10,
      placement: 'MOBILE_HOME',
      actorId: 'actor-42',
    });

    expect(prisma.systemPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ targetActorId: null }, { targetActorId: 'actor-42' }] },
      }),
    );

    expect(result.data.length).toBe(3);
    expect(result.data[0].type).toBe('SYSTEM_EVENT');
    expect(result.data[0].id).toBe('sp-1');
    expect(result.meta.signals.actorScoped).toBe(true);
    expect(result.meta.signals.systemEventsConsidered).toBe(2);
  });

  it('only fetches global system events when actorId is absent', async () => {
    const prisma = makePrisma();
    const service = new FeedService(prisma as any);

    await service.getComposedFeed({
      page: 1,
      limit: 5,
      placement: 'WEB_PUBLIC_SHOWCASE',
    });

    expect(prisma.systemPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { targetActorId: null } }),
    );
  });

  it('supports cursor pagination without repeating cards', async () => {
    const prisma = makePrisma();
    const now = Date.now();
    const service = new FeedService(prisma as any);

    prisma.post.findMany.mockResolvedValue([
      {
        id: 'post-1',
        authorActorId: 'actor-1',
        title: 'Post 1',
        content: 'P1',
        imageUrl: null,
        likesCount: 20,
        commentsCount: 10,
        createdAt: new Date(now - 10 * 60 * 1000),
      },
      {
        id: 'post-2',
        authorActorId: 'actor-2',
        title: 'Post 2',
        content: 'P2',
        imageUrl: null,
        likesCount: 4,
        commentsCount: 1,
        createdAt: new Date(now - 40 * 60 * 1000),
      },
      {
        id: 'post-3',
        authorActorId: 'actor-3',
        title: 'Post 3',
        content: 'P3',
        imageUrl: null,
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date(now - 90 * 60 * 1000),
      },
    ]);

    prisma.systemPost.findMany.mockResolvedValue([
      {
        id: 'sp-1',
        templateKey: 'trading.first_trade_completed',
        templateData: { rankingSeedScore: 0.9, distributionBucket: 'relevance' },
        targetActorId: null,
        title: 'SP1',
        renderedBody: 'B1',
        imageUrl: null,
        createdAt: new Date(now - 5 * 60 * 1000),
      },
      {
        id: 'sp-2',
        templateKey: 'governance.wiki_entity_approved',
        templateData: { rankingSeedScore: 0.5, distributionBucket: 'adjacent' },
        targetActorId: null,
        title: 'SP2',
        renderedBody: 'B2',
        imageUrl: null,
        createdAt: new Date(now - 25 * 60 * 1000),
      },
      {
        id: 'sp-3',
        templateKey: 'governance.metadata_corrected',
        templateData: { rankingSeedScore: 0.1, distributionBucket: 'exploration' },
        targetActorId: null,
        title: 'SP3',
        renderedBody: 'B3',
        imageUrl: null,
        createdAt: new Date(now - 120 * 60 * 1000),
      },
    ]);

    const page1 = await service.getComposedFeed({
      page: 1,
      limit: 2,
      placement: 'MOBILE_HOME',
    });

    expect(page1.data).toHaveLength(2);
    expect(typeof page1.meta.nextCursor).toBe('string');

    const page2 = await service.getComposedFeed({
      page: 1,
      limit: 2,
      cursor: page1.meta.nextCursor || undefined,
      placement: 'MOBILE_HOME',
    });

    const page1Ids = new Set(page1.data.map((card) => `${card.type}:${card.id}`));
    const overlap = page2.data.filter((card) => page1Ids.has(`${card.type}:${card.id}`));
    expect(overlap).toHaveLength(0);
  });

  it('includes score debug traces only when debugScores is true', async () => {
    const prisma = makePrisma();
    const now = Date.now();
    const service = new FeedService(prisma as any);

    prisma.post.findMany.mockResolvedValueOnce([
      {
        id: 'post-debug',
        authorActorId: 'actor-debug',
        title: 'Debug post',
        content: 'debug content',
        imageUrl: null,
        likesCount: 1,
        commentsCount: 1,
        createdAt: new Date(now - 30 * 60 * 1000),
      },
    ]);
    prisma.systemPost.findMany.mockResolvedValueOnce([]);

    const resultWithDebug = await service.getComposedFeed({
      page: 1,
      limit: 5,
      placement: 'MOBILE_HOME',
      debugScores: true,
    });

    expect(Array.isArray(resultWithDebug.meta.scoreDebug)).toBe(true);
    const debugScores = resultWithDebug.meta.scoreDebug || [];
    expect(debugScores).toHaveLength(1);
    expect(debugScores[0].id).toBe('post-debug');
    expect(resultWithDebug.meta.scoreDebugSummary).toBeDefined();
    const scoreDebugSummary = resultWithDebug.meta.scoreDebugSummary || {
      avgScoreByType: {},
      topBucketMix: {},
    };
    expect((scoreDebugSummary.avgScoreByType as Record<string, number>).USER_POST).toBeGreaterThan(0);
    expect((scoreDebugSummary.topBucketMix as Record<string, number>).user_post).toBeGreaterThan(0);

    prisma.post.findMany.mockResolvedValueOnce([
      {
        id: 'post-nodebug',
        authorActorId: 'actor-nodebug',
        title: 'No debug post',
        content: 'no debug content',
        imageUrl: null,
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date(now - 45 * 60 * 1000),
      },
    ]);
    prisma.systemPost.findMany.mockResolvedValueOnce([]);

    const resultWithoutDebug = await service.getComposedFeed({
      page: 1,
      limit: 5,
      placement: 'MOBILE_HOME',
    });

    expect(resultWithoutDebug.meta.scoreDebug).toBeUndefined();
    expect(resultWithoutDebug.meta.scoreDebugSummary).toBeUndefined();
  });

  it('enforces per-page bucket caps so relevance events cannot crowd out diversity', async () => {
    const prisma = makePrisma();
    const now = Date.now();
    const service = new FeedService(prisma as any);

    // 4 high-score relevance + 1 adjacent + 2 exploration — limit = 4
    // Without caps: top-4 would be all relevance (score 0.9 each)
    // With caps: ceil(4*0.55)=3 relevance + ceil(4*0.25)=1 adjacent
    prisma.post.findMany.mockResolvedValueOnce([]);
    prisma.systemPost.findMany.mockResolvedValueOnce([
      ...Array.from({ length: 4 }, (_, i) => ({
        id: `rel-${i}`,
        templateKey: 'governance.wiki_entity_approved',
        templateData: { rankingSeedScore: 0.9, distributionBucket: 'relevance' },
        targetActorId: null,
        title: `Relevance ${i}`,
        renderedBody: `Body ${i}`,
        imageUrl: null,
        createdAt: new Date(now - i * 60 * 1000),
      })),
      {
        id: 'adj-0',
        templateKey: 'trading.transaction_completed',
        templateData: { rankingSeedScore: 0.75, distributionBucket: 'adjacent' },
        targetActorId: null,
        title: 'Adjacent',
        renderedBody: 'Adjacent body',
        imageUrl: null,
        createdAt: new Date(now - 60 * 60 * 1000),
      },
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `exp-${i}`,
        templateKey: 'governance.metadata_corrected',
        templateData: { rankingSeedScore: 0.2, distributionBucket: 'exploration' },
        targetActorId: null,
        title: `Exploration ${i}`,
        renderedBody: `Exploration body ${i}`,
        imageUrl: null,
        createdAt: new Date(now - (120 + i * 10) * 60 * 1000),
      })),
    ]);

    const result = await service.getComposedFeed({
      page: 1,
      limit: 4,
      placement: 'MOBILE_HOME',
    });

    expect(result.data).toHaveLength(4);

    const relevanceCount = result.data.filter(
      (c) => c.type === 'SYSTEM_EVENT' && (c.payload as Record<string, unknown>).distributionBucket === 'relevance',
    ).length;
    const adjacentCount = result.data.filter(
      (c) => c.type === 'SYSTEM_EVENT' && (c.payload as Record<string, unknown>).distributionBucket === 'adjacent',
    ).length;

    // Cap: ceil(4*0.55)=3 relevance, ceil(4*0.25)=1 adjacent
    expect(relevanceCount).toBeLessThanOrEqual(3);
    expect(adjacentCount).toBeGreaterThanOrEqual(1);
  });

  it('keeps hard cap strict when feed inventory is only capped bucket cards', async () => {
    const prisma = makePrisma();
    const now = Date.now();
    const service = new FeedService(prisma as any);

    prisma.post.findMany.mockResolvedValueOnce([]);
    prisma.systemPost.findMany.mockResolvedValueOnce(
      Array.from({ length: 8 }, (_, i) => ({
        id: `rel-only-${i}`,
        templateKey: 'trading.first_trade_completed',
        templateData: { rankingSeedScore: 0.95, distributionBucket: 'relevance' },
        targetActorId: null,
        title: `Rel ${i}`,
        renderedBody: `Body ${i}`,
        imageUrl: null,
        createdAt: new Date(now - i * 60 * 1000),
      })),
    );

    const result = await service.getComposedFeed({
      page: 1,
      limit: 4,
      placement: 'MOBILE_HOME',
    });

    // Strict cap: ceil(4*0.55)=3. No uncapped bucket exists to fill slot #4.
    expect(result.data).toHaveLength(3);
    const relevanceCount = result.data.filter(
      (c) => c.type === 'SYSTEM_EVENT' && (c.payload as Record<string, unknown>).distributionBucket === 'relevance',
    ).length;
    expect(relevanceCount).toBe(3);
  });

  it('preserves cursor continuity across multiple underfilled pages with strict caps', async () => {
    const prisma = makePrisma();
    const now = Date.now();
    const service = new FeedService(prisma as any);

    prisma.post.findMany.mockResolvedValue([]);
    prisma.systemPost.findMany.mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        id: `rel-pag-${i}`,
        templateKey: 'trading.first_trade_completed',
        templateData: { rankingSeedScore: 0.95, distributionBucket: 'relevance' },
        targetActorId: null,
        title: `Rel ${i}`,
        renderedBody: `Body ${i}`,
        imageUrl: null,
        createdAt: new Date(now - i * 60 * 1000),
      })),
    );

    const page1 = await service.getComposedFeed({ page: 1, limit: 4, placement: 'MOBILE_HOME' });
    const page2 = await service.getComposedFeed({
      page: 1,
      limit: 4,
      placement: 'MOBILE_HOME',
      cursor: page1.meta.nextCursor || undefined,
    });
    const page3 = await service.getComposedFeed({
      page: 1,
      limit: 4,
      placement: 'MOBILE_HOME',
      cursor: page2.meta.nextCursor || undefined,
    });
    const page4 = await service.getComposedFeed({
      page: 1,
      limit: 4,
      placement: 'MOBILE_HOME',
      cursor: page3.meta.nextCursor || undefined,
    });

    expect(page1.data).toHaveLength(3);
    expect(page2.data).toHaveLength(3);
    expect(page3.data).toHaveLength(2);
    expect(page4.data).toHaveLength(0);
    expect(page4.meta.nextCursor).toBeNull();

    const allIds = [page1, page2, page3]
      .flatMap((p) => p.data.map((c) => `${c.type}:${c.id}`));
    expect(new Set(allIds).size).toBe(8);
    expect(allIds).toHaveLength(8);
  });

  it('keeps deterministic ordering and no duplicates across cursor pages on randomized mixed data', async () => {
    const prisma = makePrisma();
    const service = new FeedService(prisma as any);
    const now = Date.now();

    // Deterministic pseudo-random generator (LCG)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const posts = Array.from({ length: 70 }, (_, i) => ({
      id: `post-rnd-${i}`,
      authorActorId: `actor-${i % 5}`,
      title: `Post ${i}`,
      content: `Content ${i}`,
      imageUrl: null,
      likesCount: Math.floor(rand() * 30),
      commentsCount: Math.floor(rand() * 12),
      createdAt: new Date(now - Math.floor(rand() * 96) * 60 * 60 * 1000),
    }));

    const bucketByIndex = ['relevance', 'adjacent', 'exploration'] as const;
    const systemPosts = Array.from({ length: 90 }, (_, i) => ({
      id: `sp-rnd-${i}`,
      templateKey: i % 2 === 0 ? 'trading.first_trade_completed' : 'governance.wiki_entity_approved',
      templateData: {
        rankingSeedScore: Number((0.1 + rand() * 0.9).toFixed(4)),
        distributionBucket: bucketByIndex[i % bucketByIndex.length],
      },
      targetActorId: null,
      title: `SP ${i}`,
      renderedBody: `System body ${i}`,
      imageUrl: null,
      createdAt: new Date(now - Math.floor(rand() * 72) * 60 * 60 * 1000),
    }));

    prisma.post.findMany.mockResolvedValue(posts);
    prisma.systemPost.findMany.mockResolvedValue(systemPosts);

    const limit = 12;
    let cursor: string | undefined;
    let pageGuard = 0;
    const seen = new Set<string>();
    const orderedDebug: Array<{ type: string; id: string; score: number; createdAt: string }> = [];

    while (pageGuard < 30) {
      const page = await service.getComposedFeed({
        page: 1,
        limit,
        cursor,
        placement: 'MOBILE_HOME',
        debugScores: true,
      });

      const debug = page.meta.scoreDebug || [];
      for (const card of debug) {
        const key = `${card.type}:${card.id}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        orderedDebug.push(card);
      }

      if (!page.meta.nextCursor) break;
      cursor = page.meta.nextCursor || undefined;
      pageGuard += 1;
    }

    // No infinite pagination loops
    expect(pageGuard).toBeLessThan(30);
    expect(orderedDebug.length).toBeGreaterThan(0);

    // Verify strict monotonic order according to the service comparator
    for (let i = 0; i < orderedDebug.length - 1; i += 1) {
      const a = orderedDebug[i];
      const b = orderedDebug[i + 1];
      const cmp = (service as any).compareFeedCards(a, b);
      expect(cmp).toBeLessThanOrEqual(0);
    }

    // Determinism check: first page should be stable across repeated execution
    const runA = await service.getComposedFeed({
      page: 1,
      limit,
      placement: 'MOBILE_HOME',
      debugScores: true,
    });
    const runB = await service.getComposedFeed({
      page: 1,
      limit,
      placement: 'MOBILE_HOME',
      debugScores: true,
    });
    expect((runA.meta.scoreDebug || []).map((c) => `${c.type}:${c.id}`)).toEqual(
      (runB.meta.scoreDebug || []).map((c) => `${c.type}:${c.id}`),
    );
  });

  it('fuzzes tie-heavy datasets across multiple seeds with stable cursor invariants', async () => {
    const makeSeededRand = (seedStart: number) => {
      let seed = seedStart >>> 0;
      return () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x100000000;
      };
    };

    const seeds = Array.from({ length: 15 }, (_, i) => 1000 + i * 17);
    const limit = 10;
    const baseNow = Date.now();

    for (const seed of seeds) {
      const prisma = makePrisma();
      const service = new FeedService(prisma as any);
      const rand = makeSeededRand(seed);

      const tieDates = [
        new Date(baseNow - 5 * 60 * 1000),
        new Date(baseNow - 30 * 60 * 1000),
        new Date(baseNow - 2 * 60 * 60 * 1000),
      ];

      const posts = Array.from({ length: 36 }, (_, i) => ({
        id: `fuzz-post-${seed}-${i}`,
        authorActorId: `actor-${i % 7}`,
        title: `Post ${i}`,
        content: `Content ${i}`,
        imageUrl: null,
        likesCount: i % 4 === 0 ? 10 : 3,
        commentsCount: i % 4 === 0 ? 2 : 1,
        // Force frequent ties
        createdAt: tieDates[Math.floor(rand() * tieDates.length)],
      }));

      const buckets = ['relevance', 'adjacent', 'exploration'] as const;
      const systemPosts = Array.from({ length: 54 }, (_, i) => ({
        id: `fuzz-sp-${seed}-${i}`,
        templateKey: i % 2 === 0 ? 'trading.first_trade_completed' : 'governance.wiki_entity_approved',
        templateData: {
          // Deliberately constrained score space to force ties.
          rankingSeedScore: i % 3 === 0 ? 0.9 : i % 3 === 1 ? 0.5 : 0.2,
          distributionBucket: buckets[Math.floor(rand() * buckets.length)],
        },
        targetActorId: null,
        title: `SP ${i}`,
        renderedBody: `Body ${i}`,
        imageUrl: null,
        createdAt: tieDates[Math.floor(rand() * tieDates.length)],
      }));

      prisma.post.findMany.mockResolvedValue(posts);
      prisma.systemPost.findMany.mockResolvedValue(systemPosts);

      let cursor: string | undefined;
      let guard = 0;
      const seen = new Set<string>();
      const ordered: Array<{ type: string; id: string; score: number; createdAt: string }> = [];

      while (guard < 40) {
        const page = await service.getComposedFeed({
          page: 1,
          limit,
          placement: 'MOBILE_HOME',
          cursor,
          debugScores: true,
        });

        const debug = page.meta.scoreDebug || [];
        for (const c of debug) {
          const key = `${c.type}:${c.id}`;
          expect(seen.has(key)).toBe(false);
          seen.add(key);
          ordered.push(c);
        }

        if (!page.meta.nextCursor) break;
        cursor = page.meta.nextCursor || undefined;
        guard += 1;
      }

      expect(guard).toBeLessThan(40);
      expect(ordered.length).toBeGreaterThan(0);

      for (let i = 0; i < ordered.length - 1; i += 1) {
        const cmp = (service as any).compareFeedCards(ordered[i], ordered[i + 1]);
        expect(cmp).toBeLessThanOrEqual(0);
      }
    }
  });
});
