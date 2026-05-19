import { MatchService } from '../src/match/match.service';

describe('MatchService snapshot cache', () => {
  const makeInventorySnapshot = () => ({
    ownedCollections: new Set<string>(),
    ownedItems: new Set<string>(),
    ownedItemVersions: new Set<string>(),
    ownedCollectionTags: new Set<string>(),
    missingItemIds: new Set<string>(),
    surplusOptions: [],
  });

  const makeOwnerSnapshot = () => ({
    ownedCollections: new Set<string>(),
    ownedItems: new Set<string>(),
    ownedItemVersions: new Set<string>(),
  });

  it('prunes expired snapshot entries before reuse', () => {
    const service = new MatchService({} as any);
    const cache = (service as any).userSnapshotCache as Map<string, { snapshot: unknown; expiresAt: number }>;

    cache.set('expired', {
      snapshot: makeInventorySnapshot(),
      expiresAt: Date.now() - 1,
    });
    cache.set('fresh', {
      snapshot: makeInventorySnapshot(),
      expiresAt: Date.now() + 60_000,
    });

    (service as any).pruneExpiredSnapshotEntries(cache);

    expect(cache.has('expired')).toBe(false);
    expect(cache.has('fresh')).toBe(true);
  });

  it('caps snapshot caches to the configured maximum size', () => {
    const service = new MatchService({} as any);
    (service as any).maxSnapshotCacheEntries = 2;

    const cache = (service as any).ownerSnapshotCache as Map<string, { snapshot: unknown; expiresAt: number }>;

    (service as any).setCachedSnapshot(cache, 'owner-1', makeOwnerSnapshot());
    (service as any).setCachedSnapshot(cache, 'owner-2', makeOwnerSnapshot());
    (service as any).setCachedSnapshot(cache, 'owner-3', makeOwnerSnapshot());

    expect(cache.size).toBe(2);
    expect(cache.has('owner-1')).toBe(false);
    expect(cache.has('owner-2')).toBe(true);
    expect(cache.has('owner-3')).toBe(true);
  });

  it('returns cached snapshots only while they are fresh', () => {
    const service = new MatchService({} as any);
    const cache = (service as any).ownerSnapshotCache as Map<string, { snapshot: unknown; expiresAt: number }>;
    const snapshot = makeOwnerSnapshot();

    cache.set('owner-1', { snapshot, expiresAt: Date.now() + 10_000 });
    cache.set('owner-2', { snapshot: makeOwnerSnapshot(), expiresAt: Date.now() - 10_000 });

    expect((service as any).getCachedSnapshot(cache, 'owner-1')).toBe(snapshot);
    expect((service as any).getCachedSnapshot(cache, 'owner-2')).toBeUndefined();
    expect(cache.has('owner-2')).toBe(false);
  });

  it('covers distance, city normalization, and location fallback helpers', () => {
    const service = new MatchService({} as any);

    expect((service as any).normalizeCity(' Bogotá   d.c. ')).toBe('BOGOTA D.C.');
    expect((service as any).normalizeCity('')).toBe('');
    expect((service as any).getCountryFallbackPoint('co')).toEqual({ latitude: 4.711, longitude: -74.0721 });
    expect((service as any).getCountryFallbackPoint(undefined)).toBeUndefined();
    expect((service as any).getCityCountryFallbackPoint('co', 'Bogotá')).toEqual({ latitude: 4.711, longitude: -74.0721 });
    expect((service as any).getCityCountryFallbackPoint('co', undefined)).toBeUndefined();
    expect((service as any).toFiniteNumber('12.5')).toBe(12.5);
    expect((service as any).toFiniteNumber('nope')).toBeNull();

    const distance = (service as any).haversineDistanceKm(
      { latitude: 4.711, longitude: -74.0721 },
      { latitude: 6.2442, longitude: -75.5812 },
    );

    expect(distance).toBeGreaterThan(200);
    expect((service as any).resolveDistanceLabel(undefined)).toBeUndefined();
    expect((service as any).resolveDistanceLabel(0.8)).toBe('Muy cerca');
    expect((service as any).resolveDistanceLabel(5)).toBe('Cerca');
    expect((service as any).resolveDistanceLabel(30)).toBe('Media distancia');
    expect((service as any).resolveDistanceLabel(120)).toBe('Lejos');
  });

  it('filters exchange options, chain candidates, and highlight states', () => {
    const service = new MatchService({} as any);
    const ownerSnapshot = {
      ownedCollections: new Set(['c-owned']),
      ownedItems: new Set(['i-owned']),
      ownedItemVersions: new Set(['iv-owned']),
    };

    const exchangeOptions = [
      { type: 'collection', entityId: 'c-owned', userItemId: 'skip-1', name: 'Owned collection', imageUrl: '' },
      { type: 'item', entityId: 'i-open', userItemId: 'pick-1', name: 'Open item', imageUrl: '' },
      { type: 'itemVersion', entityId: 'iv-open', userItemId: 'pick-2', name: 'Open version', imageUrl: '' },
    ];

    expect((service as any).ownerHasEntity(ownerSnapshot, 'collection', 'c-owned')).toBe(true);
    expect((service as any).ownerHasEntity(ownerSnapshot, 'item', 'i-open')).toBe(false);
    expect((service as any).buildExchangeOptions(exchangeOptions, ownerSnapshot, 1)).toEqual([
      expect.objectContaining({ userItemId: 'pick-1' }),
    ]);

    const items = [
      { id: 'listing-1', userId: 'owner-target', type: 'item', entityId: 'entity-a' },
      { id: 'listing-2', userId: 'owner-b', type: 'item', entityId: 'entity-b' },
      { id: 'listing-3', userId: 'owner-c', type: 'collection', entityId: 'c-owned' },
    ];
    const ownerSnapshots = new Map([
      ['owner-target', ownerSnapshot],
    ]);
    const ownerNeedsFromMe = new Map([
      ['owner-b', [{ type: 'item', entityId: 'offer-1', userItemId: 'my-item-1', name: 'Offerable', imageUrl: '' }]],
      ['owner-c', [{ type: 'item', entityId: 'offer-2', userItemId: 'my-item-2', name: 'Ignored', imageUrl: '' }]],
    ]);

    expect((service as any).computeChainCandidates(items[0], items as any, ownerSnapshots as any, ownerNeedsFromMe as any)).toEqual([
      expect.objectContaining({ viaListingId: 'listing-2', offerUserItemId: 'my-item-1' }),
    ]);

    expect((service as any).resolveHighlight('ForSale', { needsItem: true, mutualMatch: false, chainMatch: false })).toEqual(
      { matchLevel: 'needs', highlight: 'gold', pulse: true, matchTier: 'FM' },
    );
    expect((service as any).resolveHighlight('ForTrade', { needsItem: true, mutualMatch: true, chainMatch: false })).toEqual(
      { matchLevel: 'mutual', highlight: 'gold', pulse: true, matchTier: 'FM' },
    );
    expect((service as any).resolveHighlight('ForTrade', { needsItem: false, mutualMatch: false, chainMatch: true })).toEqual(
      { matchLevel: 'chain', highlight: 'orange', pulse: false, matchTier: 'M' },
    );
    expect((service as any).resolveHighlight('ForAuction', { needsItem: true, mutualMatch: false, chainMatch: false })).toEqual(
      { matchLevel: 'needs', highlight: 'orange', pulse: false, matchTier: 'M' },
    );
    expect((service as any).resolveHighlight('Trading', { needsItem: true, mutualMatch: true, chainMatch: true })).toEqual(
      { matchLevel: 'none', highlight: 'none', pulse: false, matchTier: 'NA' },
    );
  });

  it('aggregates trading stats across collection, item, and version statuses', async () => {
    const count = jest.fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(6)
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(9);
    const service = new MatchService({
      userCollection: { count },
      userItem: { count },
      userItemVersion: { count },
    } as any);

    await expect(service.getTradingStats()).resolves.toEqual({
      TotalItems: 45,
      NeedsItemCount: 0,
      MutualMatchCount: 0,
      PerfectMatchCount: 0,
      ForSaleCount: 12,
      ForTradeCount: 15,
      ForAuctionCount: 18,
    });
  });

  it('assembles marketplace entries in getTrading, filters offered listings, and ranks by distance', async () => {
    const countCollection = jest.fn()
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    const countItem = jest.fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    const countItemVersion = jest.fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    const tradingOfferFindMany = jest.fn().mockResolvedValue([
      { UserCollectionId: 'uc-blocked', UserItemId: null, UserItemVersionId: null },
    ]);
    const userCollectionFindMany = jest.fn().mockResolvedValue([
      {
        Id: 'uc-near',
        UserId: 'owner-near',
        Status: 'ForSale',
        CollectionId: 'collection-1',
        Condition: 'Mint',
        AcquisitionType: 'ManualEntry',
        PricePaid: 100,
        CurrentEstimatedValue: 120,
        Currency: 'USD',
        Nickname: null,
        Location: null,
        StorageReference: null,
        Notes: null,
        SpecialCharacteristics: null,
        UpdatedAt: new Date('2026-04-14T10:00:00.000Z'),
        CreatedAt: new Date('2026-04-10T10:00:00.000Z'),
        collection: {
          id: 'collection-1',
          name: 'Album Near',
          slug: 'album-near',
          description: 'Near album',
          imageUrl: 'https://img/album-near.png',
          thumbnailUrl: 'https://img/album-near-thumb.png',
          year: 2026,
          totalItems: 10,
          edition: 'First',
          series: 'World Cup',
          officialUrl: 'https://example.com/album-near',
          releaseDate: new Date('2026-01-01T00:00:00.000Z'),
          isLimitedEdition: true,
          totalPrintRun: 500,
          rarity: 'Epic',
          publisher: { name: 'Panini' },
          collectionTag: { id: 'tag-1', name: 'FIFA' },
          collectionType: { name: 'Album', slug: 'album' },
        },
      },
      {
        Id: 'uc-blocked',
        UserId: 'owner-blocked',
        Status: 'ForTrade',
        CollectionId: 'collection-blocked',
        Condition: 'Mint',
        AcquisitionType: 'ManualEntry',
        PricePaid: 80,
        CurrentEstimatedValue: 90,
        Currency: 'USD',
        Nickname: null,
        Location: null,
        StorageReference: null,
        Notes: null,
        SpecialCharacteristics: null,
        UpdatedAt: new Date('2026-04-14T12:00:00.000Z'),
        CreatedAt: new Date('2026-04-11T10:00:00.000Z'),
        collection: {
          id: 'collection-blocked',
          name: 'Blocked Album',
          slug: 'blocked-album',
          description: null,
          imageUrl: 'https://img/blocked.png',
          thumbnailUrl: null,
          year: 2024,
          totalItems: 4,
          edition: null,
          series: null,
          officialUrl: null,
          releaseDate: null,
          isLimitedEdition: false,
          totalPrintRun: null,
          rarity: null,
          publisher: { name: 'Topps' },
          collectionTag: { id: 'tag-2', name: 'NBA' },
          collectionType: { name: 'Album', slug: 'album' },
        },
      },
    ]);
    const userItemFindMany = jest.fn()
      .mockResolvedValueOnce([
        {
          Id: 'ui-mid',
          UserId: 'owner-mid',
          Status: 'ForTrade',
          ItemId: 'item-1',
          Condition: 'NearMint',
          AcquisitionType: 'Purchase',
          PricePaid: 45,
          CurrentEstimatedValue: 50,
          Currency: 'USD',
          Nickname: null,
          Location: null,
          StorageReference: null,
          Notes: null,
          SpecialCharacteristics: null,
          UpdatedAt: new Date('2026-04-14T09:00:00.000Z'),
          CreatedAt: new Date('2026-04-09T09:00:00.000Z'),
          item: {
            id: 'item-1',
            name: 'Sticker Mid',
            slug: 'sticker-mid',
            description: 'Mid item',
            imageUrl: 'https://img/item-mid.png',
            number: '10',
            rarity: 'Rare',
            subset: 'Base',
            isChase: false,
            isPromo: false,
            isError: false,
            collection: {
              id: 'collection-2',
              name: 'Album Mid',
              year: 2025,
              edition: 'Second',
              series: 'Legends',
              officialUrl: 'https://example.com/album-mid',
              releaseDate: new Date('2025-01-01T00:00:00.000Z'),
              isLimitedEdition: false,
              totalPrintRun: 1000,
              publisher: { name: 'Panini' },
              collectionTag: { id: 'tag-1', name: 'FIFA' },
            },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          UserId: 'owner-near',
          CurrentEstimatedValue: 35,
          item: { collectionId: 'collection-1' },
        },
      ]);
    const userItemVersionFindMany = jest.fn()
      .mockResolvedValueOnce([
        {
          Id: 'uiv-far',
          UserId: 'owner-far',
          Status: 'ForAuction',
          ItemVersionId: 'item-version-1',
          Condition: 'Mint',
          AcquisitionType: 'Trade',
          PricePaid: 65,
          CurrentEstimatedValue: 70,
          Currency: 'USD',
          Nickname: null,
          Location: null,
          StorageReference: null,
          Notes: null,
          SpecialCharacteristics: null,
          UpdatedAt: new Date('2026-04-14T08:00:00.000Z'),
          CreatedAt: new Date('2026-04-08T08:00:00.000Z'),
          itemVersion: {
            id: 'item-version-1',
            versionName: 'Parallel Gold',
            versionCode: 'GOLD',
            slug: 'parallel-gold',
            imageUrl: 'https://img/version.png',
            estimatedValue: 82,
            colorVariant: 'Gold',
            finish: 'Glossy',
            serialNumberRange: '1/99',
            autographDetails: null,
            gradingService: 'PSA',
            gradeValue: '10',
            description: 'Version item',
            rarity: 'Legendary',
            item: {
              id: 'item-2',
              name: 'Sticker Far',
              number: '22',
              description: 'Far item',
              imageUrl: 'https://img/item-far.png',
              subset: 'Parallel',
              isChase: true,
              isPromo: false,
              isError: false,
              collection: {
                id: 'collection-3',
                name: 'Album Far',
                year: 2023,
                edition: 'Third',
                series: 'Retro',
                officialUrl: 'https://example.com/album-far',
                releaseDate: new Date('2023-01-01T00:00:00.000Z'),
                isLimitedEdition: true,
                totalPrintRun: 99,
                publisher: { name: 'Upper Deck' },
                collectionTag: { id: 'tag-3', name: 'NFL' },
              },
            },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          UserId: 'owner-near',
          CurrentEstimatedValue: 65,
          itemVersion: { item: { collectionId: 'collection-1' } },
        },
      ]);
    const itemFindMany = jest.fn()
      .mockResolvedValueOnce([
        { estimatedValue: 80, item: { collectionId: 'collection-1' } },
      ]);
    const itemVersionFindMany = jest.fn().mockResolvedValue([
      { estimatedValue: 80, item: { collectionId: 'collection-1' } },
    ]);
    const profileFindMany = jest.fn().mockResolvedValue([
      {
        id: 'user-1',
        authUserId: 'user-1',
        countryCode: 'CO',
        city: 'Bogota',
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'exact',
          lastLatitude: 4.711,
          lastLongitude: -74.0721,
        },
      },
      {
        id: 'owner-near',
        authUserId: 'owner-near',
        countryCode: 'CO',
        city: 'Bogota',
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'off',
          lastLatitude: null,
          lastLongitude: null,
        },
      },
      {
        id: 'owner-mid',
        authUserId: 'owner-mid',
        countryCode: 'PE',
        city: 'Lima',
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'off',
          lastLatitude: null,
          lastLongitude: null,
        },
      },
      {
        id: 'owner-far',
        authUserId: 'owner-far',
        countryCode: null,
        city: null,
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'off',
          lastLatitude: null,
          lastLongitude: null,
        },
      },
    ]);

    const service = new MatchService({
      userCollection: { count: countCollection, findMany: userCollectionFindMany },
      userItem: { count: countItem, findMany: userItemFindMany },
      userItemVersion: { count: countItemVersion, findMany: userItemVersionFindMany },
      tradingOffer: { findMany: tradingOfferFindMany },
      item: { findMany: itemFindMany },
      itemVersion: { findMany: itemVersionFindMany },
      profile: { findMany: profileFindMany },
    } as any);

    jest.spyOn(service as any, 'applyMatching').mockImplementation(async (_userId: string, items: any[]) => ({
      items,
      total: items.length,
      stats: {
        totalItems: items.length,
        needsItemCount: 0,
        mutualMatchCount: 0,
        perfectMatchCount: 0,
        forSaleCount: items.filter((item) => item.status === 'ForSale').length,
        forTradeCount: items.filter((item) => item.status === 'ForTrade').length,
        forAuctionCount: items.filter((item) => item.status === 'ForAuction').length,
      },
    }));
    jest.spyOn(service as any, 'getUserSnapshot').mockResolvedValue({
      ownedCollections: new Set(['collection-1']),
      ownedItems: new Set(),
      ownedItemVersions: new Set(),
      ownedCollectionTags: new Set(['tag-1']),
      missingItemIds: new Set(),
      surplusOptions: [],
    });

    const result = await service.getTrading('user-1', { limit: 10, offset: 0 });

    expect(result.total).toBe(3);
    expect(result.items).toHaveLength(3);
    expect(result.items.map((item) => item.id)).toEqual(['uc-near', 'ui-mid', 'uiv-far']);
    expect(result.items.find((item) => item.id === 'uc-blocked')).toBeUndefined();

    const collectionEntry = result.items.find((item) => item.id === 'uc-near');
    expect(collectionEntry).toEqual(
      expect.objectContaining({
        collectionCompletion: 20,
        collectionInventoryValue: 100,
        collectionMarketValue: 80,
        distanceLabel: 'Muy cerca',
        distanceKm: 0,
      }),
    );

    const versionEntry = result.items.find((item) => item.id === 'uiv-far');
    expect(versionEntry).toEqual(
      expect.objectContaining({
        templateMarketValue: 82,
        inventoryValue: 70,
      }),
    );
  });

  it('applies needs, mutual and chain matching paths with onlyMatches filtering', async () => {
    const service = new MatchService({} as any);
    const baseDate = new Date('2026-04-14T10:00:00.000Z');

    jest.spyOn(service as any, 'getUserSnapshot').mockResolvedValue({
      ownedCollections: new Set(['collection-owned']),
      ownedItems: new Set(),
      ownedItemVersions: new Set(),
      ownedCollectionTags: new Set(['tag-1']),
      missingItemIds: new Set(['missing-sale', 'missing-trade', 'missing-chain']),
      surplusOptions: [
        {
          type: 'item',
          userItemId: 'my-offer-1',
          entityId: 'my-entity',
          name: 'My Offer',
          imageUrl: 'https://img/my-offer.png',
        },
      ],
    });
    jest.spyOn(service as any, 'getCommittedOfferedItemIds').mockResolvedValue(new Set());
    jest.spyOn(service as any, 'getOwnerSnapshots').mockResolvedValue(
      new Map([
        [
          'mutual-owner',
          {
            ownedCollections: new Set(),
            ownedItems: new Set(),
            ownedItemVersions: new Set(),
          },
        ],
        [
          'chain-target-owner',
          {
            ownedCollections: new Set(),
            ownedItems: new Set(['my-entity']),
            ownedItemVersions: new Set(),
          },
        ],
        [
          'bridge-owner',
          {
            ownedCollections: new Set(),
            ownedItems: new Set(),
            ownedItemVersions: new Set(),
          },
        ],
      ]),
    );

    const items = [
      {
        id: 'sale-needed',
        type: 'item',
        userId: 'sale-owner',
        status: 'ForSale',
        entityId: 'missing-sale',
        updatedAt: baseDate,
        createdAt: baseDate,
      },
      {
        id: 'trade-mutual',
        type: 'item',
        userId: 'mutual-owner',
        status: 'ForTrade',
        entityId: 'missing-trade',
        updatedAt: new Date('2026-04-14T09:00:00.000Z'),
        createdAt: baseDate,
      },
      {
        id: 'trade-chain',
        type: 'item',
        userId: 'chain-target-owner',
        status: 'ForTrade',
        entityId: 'missing-chain',
        updatedAt: new Date('2026-04-14T08:00:00.000Z'),
        createdAt: baseDate,
      },
      {
        id: 'bridge-listing',
        type: 'item',
        userId: 'bridge-owner',
        status: 'ForTrade',
        entityId: 'bridge-entity',
        updatedAt: new Date('2026-04-14T07:00:00.000Z'),
        createdAt: baseDate,
      },
      {
        id: 'unmatched',
        type: 'item',
        userId: 'other-owner',
        status: 'ForTrade',
        entityId: 'not-needed',
        updatedAt: new Date('2026-04-14T06:00:00.000Z'),
        createdAt: baseDate,
      },
    ] as any[];

    const result = await (service as any).applyMatching('user-1', items, {
      includeStats: true,
      onlyMatches: true,
    });

    expect(result.total).toBe(3);
    expect(result.items.map((item: any) => item.id)).toEqual(['sale-needed', 'trade-mutual', 'trade-chain']);
    expect(result.items.find((item: any) => item.id === 'sale-needed')).toEqual(
      expect.objectContaining({
        needsItem: true,
        mutualMatch: false,
        perfectMatch: true,
        matchLevel: 'needs',
        matchTier: 'FM',
      }),
    );
    expect(result.items.find((item: any) => item.id === 'trade-mutual')).toEqual(
      expect.objectContaining({
        needsItem: true,
        mutualMatch: true,
        perfectMatch: true,
        matchLevel: 'mutual',
        exchangeOptions: [expect.objectContaining({ userItemId: 'my-offer-1' })],
      }),
    );
    expect(result.items.find((item: any) => item.id === 'trade-chain')).toEqual(
      expect.objectContaining({
        needsItem: true,
        mutualMatch: false,
        perfectMatch: false,
        matchLevel: 'chain',
        chainCandidates: [expect.objectContaining({ viaListingId: 'trade-mutual', offerUserItemId: 'my-offer-1' })],
      }),
    );
    expect(result.stats).toEqual({
      totalItems: 3,
      needsItemCount: 3,
      mutualMatchCount: 1,
      perfectMatchCount: 2,
      forSaleCount: 1,
      forTradeCount: 2,
      forAuctionCount: 0,
    });
  });

  it('sorts recommendations by mutual, needs and chain priority', async () => {
    const service = new MatchService({} as any);
    const marketplaceItems = [
      { id: 'raw-1' },
      { id: 'raw-2' },
      { id: 'raw-3' },
      { id: 'raw-4' },
    ];
    jest.spyOn(service as any, 'fetchMarketplaceItems').mockResolvedValue({
      items: marketplaceItems,
      total: 4,
    });
    jest.spyOn(service as any, 'applyMatching').mockResolvedValue({
      items: [
        {
          id: 'plain-newest',
          mutualMatch: false,
          needsItem: false,
          matchLevel: 'none',
          updatedAt: new Date('2026-04-14T13:00:00.000Z'),
        },
        {
          id: 'chain-item',
          mutualMatch: false,
          needsItem: false,
          matchLevel: 'chain',
          updatedAt: new Date('2026-04-14T12:00:00.000Z'),
        },
        {
          id: 'needs-item',
          mutualMatch: false,
          needsItem: true,
          matchLevel: 'needs',
          updatedAt: new Date('2026-04-14T11:00:00.000Z'),
        },
        {
          id: 'mutual-item',
          mutualMatch: true,
          needsItem: true,
          matchLevel: 'mutual',
          updatedAt: new Date('2026-04-14T10:00:00.000Z'),
        },
      ],
      total: 4,
      stats: {
        totalItems: 4,
        needsItemCount: 2,
        mutualMatchCount: 1,
        perfectMatchCount: 1,
        forSaleCount: 1,
        forTradeCount: 3,
        forAuctionCount: 0,
      },
    });

    const result = await service.getRecommendations('user-1', {
      limit: 4,
      offset: 5,
      onlyMatches: true,
    });

    expect((service as any).fetchMarketplaceItems).toHaveBeenCalledWith('user-1', {
      limit: 12,
      offset: 5,
    });
    expect((service as any).applyMatching).toHaveBeenCalledWith('user-1', marketplaceItems, {
      includeStats: true,
      onlyMatches: true,
    });
    expect(result.items.map((item) => item.id)).toEqual([
      'mutual-item',
      'needs-item',
      'chain-item',
      'plain-newest',
    ]);
    expect(result.stats.mutualMatchCount).toBe(1);
    expect(result.total).toBe(4);
  });

  it('builds and caches user snapshots with duplicates, offerables, and missing item detection', async () => {
    const userCollectionFindMany = jest.fn().mockResolvedValue([
      {
        Id: 'uc-1',
        UserId: 'user-1',
        CollectionId: 'collection-a',
        Status: 'Active',
        CreatedAt: new Date('2026-04-01T10:00:00.000Z'),
        Condition: 'Mint',
        CurrentEstimatedValue: 50,
        PricePaid: 45,
        Currency: 'USD',
        collection: {
          id: 'collection-a',
          name: 'Collection A',
          imageUrl: 'https://img/a.png',
          thumbnailUrl: null,
          rarity: 'Rare',
          collectionTag: { id: 'tag-a', name: 'FIFA' },
        },
      },
      {
        Id: 'uc-2',
        UserId: 'user-1',
        CollectionId: 'collection-a',
        Status: 'ForSale',
        CreatedAt: new Date('2026-04-02T10:00:00.000Z'),
        Condition: 'NearMint',
        CurrentEstimatedValue: 55,
        PricePaid: 40,
        Currency: 'USD',
        collection: {
          id: 'collection-a',
          name: 'Collection A',
          imageUrl: 'https://img/a.png',
          thumbnailUrl: null,
          rarity: 'Rare',
          collectionTag: { id: 'tag-a', name: 'FIFA' },
        },
      },
    ]);
    const userItemFindMany = jest.fn().mockResolvedValue([
      {
        Id: 'ui-1',
        UserId: 'user-1',
        ItemId: 'item-a',
        Status: 'Active',
        CreatedAt: new Date('2026-04-01T10:00:00.000Z'),
        Condition: 'Mint',
        CurrentEstimatedValue: 20,
        PricePaid: 15,
        Currency: 'USD',
        item: {
          id: 'item-a',
          name: 'Item A',
          imageUrl: 'https://img/item-a.png',
          number: '10',
          rarity: 'Common',
          collection: {
            id: 'collection-a',
            name: 'Collection A',
            collectionTag: { id: 'tag-a', name: 'FIFA' },
          },
        },
      },
      {
        Id: 'ui-2',
        UserId: 'user-1',
        ItemId: 'item-a',
        Status: 'ForTrade',
        CreatedAt: new Date('2026-04-03T10:00:00.000Z'),
        Condition: 'Mint',
        CurrentEstimatedValue: 25,
        PricePaid: 15,
        Currency: 'USD',
        item: {
          id: 'item-a',
          name: 'Item A',
          imageUrl: 'https://img/item-a.png',
          number: '10',
          rarity: 'Common',
          collection: {
            id: 'collection-a',
            name: 'Collection A',
            collectionTag: { id: 'tag-a', name: 'FIFA' },
          },
        },
      },
    ]);
    const userItemVersionFindMany = jest.fn().mockResolvedValue([
      {
        Id: 'uiv-1',
        UserId: 'user-1',
        ItemVersionId: 'version-a',
        Status: 'ForAuction',
        CreatedAt: new Date('2026-04-01T10:00:00.000Z'),
        Condition: 'Mint',
        CurrentEstimatedValue: 30,
        PricePaid: 22,
        Currency: 'USD',
        itemVersion: {
          id: 'version-a',
          versionName: 'Parallel',
          imageUrl: 'https://img/version-a.png',
          rarity: 'Epic',
          item: {
            id: 'item-version-parent',
            name: 'Item Parent',
            number: '22',
            imageUrl: 'https://img/item-parent.png',
            rarity: 'Rare',
            collection: {
              id: 'collection-a',
              name: 'Collection A',
              collectionTag: { id: 'tag-a', name: 'FIFA' },
            },
          },
        },
      },
      {
        Id: 'uiv-2',
        UserId: 'user-1',
        ItemVersionId: 'version-a',
        Status: 'Trading',
        CreatedAt: new Date('2026-04-04T10:00:00.000Z'),
        Condition: 'Mint',
        CurrentEstimatedValue: 32,
        PricePaid: 22,
        Currency: 'USD',
        itemVersion: {
          id: 'version-a',
          versionName: 'Parallel',
          imageUrl: 'https://img/version-a.png',
          rarity: 'Epic',
          item: {
            id: 'item-version-parent',
            name: 'Item Parent',
            number: '22',
            imageUrl: 'https://img/item-parent.png',
            rarity: 'Rare',
            collection: {
              id: 'collection-a',
              name: 'Collection A',
              collectionTag: { id: 'tag-a', name: 'FIFA' },
            },
          },
        },
      },
    ]);
    const itemFindMany = jest.fn().mockResolvedValue([{ id: 'item-missing' }]);

    const service = new MatchService({
      userCollection: { findMany: userCollectionFindMany },
      userItem: { findMany: userItemFindMany },
      userItemVersion: { findMany: userItemVersionFindMany },
      item: { findMany: itemFindMany },
    } as any);

    const first = await (service as any).getUserSnapshot('user-1');
    const second = await (service as any).getUserSnapshot('user-1');

    expect(first).toBe(second);
    expect(first.ownedCollectionTags.has('tag-a')).toBe(true);
    expect(first.missingItemIds.has('item-missing')).toBe(true);
    expect(first.surplusOptions.some((opt: any) => opt.userItemId === 'uc-2')).toBe(true);
    expect(first.surplusOptions.some((opt: any) => opt.userItemId === 'ui-2')).toBe(true);
    expect(first.surplusOptions.some((opt: any) => opt.userItemId === 'uiv-1')).toBe(true);
    expect(first.surplusOptions.some((opt: any) => opt.userItemId === 'uiv-2')).toBe(true);

    expect(userCollectionFindMany).toHaveBeenCalledTimes(1);
    expect(userItemFindMany).toHaveBeenCalledTimes(1);
    expect(userItemVersionFindMany).toHaveBeenCalledTimes(1);
    expect(itemFindMany).toHaveBeenCalledTimes(1);
  });

  it('maps user locations using exact coordinates and city-country fallback', async () => {
    const profileFindMany = jest.fn().mockResolvedValue([
      {
        id: 'viewer-profile',
        authUserId: 'viewer-auth',
        countryCode: 'CO',
        city: 'Bogota',
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'exact',
          lastLatitude: 4.711,
          lastLongitude: -74.0721,
        },
      },
      {
        id: 'fallback-profile',
        authUserId: 'fallback-auth',
        countryCode: 'PE',
        city: 'Lima',
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'off',
          lastLatitude: null,
          lastLongitude: null,
        },
      },
      {
        id: 'missing-profile',
        authUserId: 'missing-auth',
        countryCode: null,
        city: null,
        geoCountryCode: null,
        geoCity: null,
        userSettings: {
          locationPrecision: 'off',
          lastLatitude: null,
          lastLongitude: null,
        },
      },
    ]);

    const service = new MatchService({ profile: { findMany: profileFindMany } } as any);

    const locations = await (service as any).getUserLocations([
      'viewer-profile',
      'fallback-profile',
      'missing-profile',
      'viewer-profile',
    ]);

    expect(locations.get('viewer-profile')).toEqual({ latitude: 4.711, longitude: -74.0721 });
    expect(locations.get('fallback-profile')).toEqual({ latitude: -12.0464, longitude: -77.0428 });
    expect(locations.has('missing-profile')).toBe(false);
  });

  it('resolves owner snapshots with cache hit and missing owners fetch', async () => {
    const ownerCollectionFindMany = jest.fn().mockResolvedValue([
      { UserId: 'owner-live', CollectionId: 'collection-live' },
    ]);
    const ownerItemFindMany = jest.fn().mockResolvedValue([
      { UserId: 'owner-live', ItemId: 'item-live' },
    ]);
    const ownerItemVersionFindMany = jest.fn().mockResolvedValue([
      { UserId: 'owner-live', ItemVersionId: 'version-live' },
    ]);

    const service = new MatchService({
      userCollection: { findMany: ownerCollectionFindMany },
      userItem: { findMany: ownerItemFindMany },
      userItemVersion: { findMany: ownerItemVersionFindMany },
    } as any);

    (service as any).setCachedSnapshot((service as any).ownerSnapshotCache, 'owner-cached', {
      ownedCollections: new Set(['collection-cached']),
      ownedItems: new Set(['item-cached']),
      ownedItemVersions: new Set(['version-cached']),
    });

    const snapshots = await (service as any).getOwnerSnapshots(['owner-cached', 'owner-live']);

    expect(snapshots.get('owner-cached')).toEqual(
      expect.objectContaining({
        ownedCollections: expect.any(Set),
        ownedItems: expect.any(Set),
        ownedItemVersions: expect.any(Set),
      }),
    );
    expect(snapshots.get('owner-live')?.ownedCollections.has('collection-live')).toBe(true);
    expect(snapshots.get('owner-live')?.ownedItems.has('item-live')).toBe(true);
    expect(snapshots.get('owner-live')?.ownedItemVersions.has('version-live')).toBe(true);
    expect(ownerCollectionFindMany).toHaveBeenCalledTimes(1);
    expect(ownerItemFindMany).toHaveBeenCalledTimes(1);
    expect(ownerItemVersionFindMany).toHaveBeenCalledTimes(1);
  });
});
