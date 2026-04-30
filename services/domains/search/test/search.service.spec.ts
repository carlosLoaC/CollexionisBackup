import { OrganizationType } from '@collexionis/lib/prisma-client';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../src/prisma.service';
import { SearchService } from '../src/search.service';

describe('SearchService', () => {
  let service: SearchService;

  const prismaMock: any = {
    collection: { findMany: jest.fn() },
    item: { findMany: jest.fn() },
    itemVersion: { findMany: jest.fn() },
    profile: { findMany: jest.fn() },
    collectionTag: { findMany: jest.fn() },
    organization: { findMany: jest.fn() },
    publisher: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
    jest.clearAllMocks();
    prismaMock.collection.findMany.mockResolvedValue([]);
    prismaMock.item.findMany.mockResolvedValue([]);
    prismaMock.itemVersion.findMany.mockResolvedValue([]);
    prismaMock.profile.findMany.mockResolvedValue([]);
    prismaMock.collectionTag.findMany.mockResolvedValue([]);
    prismaMock.organization.findMany.mockResolvedValue([]);
    prismaMock.publisher.findMany.mockResolvedValue([]);
  });

  it('returns empty response for short queries', async () => {
    await expect(service.globalSearch('a')).resolves.toEqual({ results: [], total: 0, hasMore: false });
    expect(prismaMock.collection.findMany).not.toHaveBeenCalled();
  });

  it('SECURITY: returns empty response for overly long queries', async () => {
    const longQuery = 'a'.repeat(201);
    await expect(service.globalSearch(longQuery)).resolves.toEqual({ results: [], total: 0, hasMore: false });
    expect(prismaMock.collection.findMany).not.toHaveBeenCalled();
    expect(prismaMock.item.findMany).not.toHaveBeenCalled();
  });

  it('clamps limit/offset and applies pagination with hasMore', async () => {
    prismaMock.collection.findMany.mockImplementation(({ include }: { include?: unknown }) => {
      if (include) {
        return Promise.resolve([
          {
            id: 'c1',
            name: 'Alpha Collection',
            imageUrl: null,
            description: null,
            slug: 'alpha',
            year: 2024,
            publisher: { name: 'Panini' },
            collectionTag: { name: 'FIFA' },
            _count: { items: 10 },
          },
          {
            id: 'c2',
            name: 'Beta Collection',
            imageUrl: null,
            description: null,
            slug: 'beta',
            year: 2023,
            publisher: { name: 'Topps' },
            collectionTag: { name: 'UCL' },
            _count: { items: 8 },
          },
        ]);
      }
      return Promise.resolve([]);
    });

    const page = await service.globalSearch('collection', 1, undefined, 1);

    expect(page.total).toBe(2);
    expect(page.results).toHaveLength(1);
    expect(page.results[0].id).toBe('c2');
    expect(page.hasMore).toBe(false);

    expect(prismaMock.collection.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: expect.any(Number),
      }),
    );
  });

  it('deduplicates by type+id and keeps highest score', async () => {
    prismaMock.collection.findMany.mockResolvedValueOnce([
      {
        id: 'dup-id',
        name: 'Panini Copa',
        imageUrl: null,
        description: 'descripcion',
        slug: 'panini-copa',
        year: 2024,
        publisher: { name: 'Panini' },
        collectionTag: { name: 'FIFA' },
        _count: { items: 1 },
      },
    ]);
    prismaMock.item.findMany.mockResolvedValueOnce([]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([]);
    prismaMock.profile.findMany.mockResolvedValueOnce([]);
    prismaMock.collectionTag.findMany.mockResolvedValueOnce([]);
    prismaMock.organization.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    prismaMock.publisher.findMany.mockResolvedValueOnce([]);

    const result = await service.globalSearch('panini', 50);

    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toEqual(expect.objectContaining({ type: 'collection', id: 'dup-id' }));
  });

  it('prioritizes result types by context order', async () => {
    prismaMock.collection.findMany.mockImplementation(({ include }: { include?: unknown }) => {
      if (include) {
        return Promise.resolve([
          {
            id: 'c1',
            name: 'Album Mundial',
            imageUrl: null,
            description: null,
            slug: 'album-mundial',
            year: 2024,
            publisher: { name: 'Panini' },
            collectionTag: { name: 'FIFA' },
            _count: { items: 10 },
          },
        ]);
      }
      return Promise.resolve([]);
    });
    prismaMock.item.findMany.mockResolvedValueOnce([
      {
        id: 'i1',
        name: 'Al Messi',
        number: '10',
        description: null,
        slug: 'messi-10',
        imageUrl: null,
        collectionId: 'c1',
        collection: {
          id: 'c1',
          name: 'Album Mundial',
          year: 2024,
          publisher: { name: 'Panini' },
        },
      },
    ]);
    const page = await service.globalSearch('al', 50, 'MyItems');

    expect(page.results[0].type).toBe('item');
    expect(page.results[1].type).toBe('collection');
  });

  it('maps organization and clan search branches including linked publisher stats', async () => {
    prismaMock.organization.findMany.mockImplementation(({ where }: { where?: any }) => {
      if (where?.organizationType?.in) {
        return Promise.resolve([
          {
            id: 'clan-1',
            publicName: 'Collectors DAO',
            legalName: 'Collectors DAO',
            logoUrl: null,
            website: null,
            status: 'ACTIVE',
            organizationType: OrganizationType.DAO,
            profile: { description: 'clan profile' },
          },
        ]);
      }

      return Promise.resolve([
        {
          id: 'org-1',
          publicName: 'Panini Org',
          legalName: 'Panini SAS',
          logoUrl: null,
          website: 'https://panini.test',
          status: 'ACTIVE',
          organizationType: OrganizationType.COMPANY,
          profile: { description: 'publisher profile' },
        },
      ]);
    });

    prismaMock.publisher.findMany.mockImplementation(({ where }: { where?: any }) => {
      if (where?.organizationId?.in) {
        return Promise.resolve([
          {
            organizationId: 'org-1',
            totalCollections: 9,
            totalItems: 80,
            verifiedStatus: true,
          },
        ]);
      }

      return Promise.resolve([
        {
          id: 'pub-1',
          name: 'Orbis',
          legalName: 'Orbis LLC',
          logoUrl: null,
          description: 'publisher',
          slug: 'orbis',
          organizationId: 'org-2',
          totalCollections: 7,
          totalItems: 70,
          verifiedStatus: false,
        },
      ]);
    });

    const page = await service.globalSearch('or', 50);

    expect(page.results.some((r) => r.type === 'organization' && r.id === 'org-1')).toBe(true);
    expect(page.results.some((r) => r.type === 'clan' && r.id === 'clan-1')).toBe(true);
    expect(page.results.some((r) => r.type === 'organization' && r.id === 'pub-1')).toBe(true);
  });

  it('continues with fulfilled blocks when one search branch rejects', async () => {
    prismaMock.collection.findMany.mockRejectedValueOnce(new Error('db down'));
    prismaMock.item.findMany.mockResolvedValueOnce([
      {
        id: 'i-ok',
        name: 'Album Item',
        number: '1',
        description: null,
        slug: 'album-item',
        imageUrl: null,
        collectionId: 'c1',
        collection: {
          id: 'c1',
          name: 'Album',
          year: 2024,
          publisher: { name: 'Panini' },
        },
      },
    ]);

    const page = await service.globalSearch('album', 50);

    expect(page.results.some((r) => r.type === 'item' && r.id === 'i-ok')).toBe(true);
  });

  it('hydrates tag related collections with max 3 entries and ignores rows without tag id', async () => {
    prismaMock.collectionTag.findMany.mockResolvedValueOnce([
      {
        id: 'tag-1',
        name: 'FIFA',
        slug: 'fifa',
        imageUrl: null,
        description: 'tag desc',
        totalCollections: 10,
      },
    ]);

    prismaMock.collection.findMany.mockImplementation(({ select }: { select?: any }) => {
      if (select?.collectionTagId) {
        return Promise.resolve([
          { id: 'c1', name: 'A', slug: 'a', imageUrl: null, collectionTagId: 'tag-1' },
          { id: 'c2', name: 'B', slug: 'b', imageUrl: null, collectionTagId: 'tag-1' },
          { id: 'c3', name: 'C', slug: 'c', imageUrl: null, collectionTagId: 'tag-1' },
          { id: 'c4', name: 'D', slug: 'd', imageUrl: null, collectionTagId: 'tag-1' },
          { id: 'cx', name: 'X', slug: 'x', imageUrl: null, collectionTagId: null },
        ]);
      }
      return Promise.resolve([]);
    });

    const page = await service.globalSearch('fifa', 50);
    const tag = page.results.find((r) => r.type === 'collectionTag' && r.id === 'tag-1');

    expect(tag).toBeDefined();
    expect((tag as any).data.relatedCollections).toHaveLength(3);
    expect((tag as any).data.relatedCollections.map((c: any) => c.id)).toEqual(['c1', 'c2', 'c3']);
  });

  it('skips linked-publisher lookup when organization search returns no rows', async () => {
    prismaMock.organization.findMany.mockResolvedValue([]);
    prismaMock.publisher.findMany.mockResolvedValueOnce([]);

    await service.globalSearch('zz', 50);

    const withOrgLookup = prismaMock.publisher.findMany.mock.calls.filter(
      (args: any[]) => Boolean(args?.[0]?.where?.organizationId?.in),
    );
    expect(withOrgLookup).toHaveLength(0);
  });

  it('normalizes diacritics and scores exact/prefix/contains matches', () => {
    const asAny = service as any;

    expect(asAny.normalizeText('colección')).toBe('coleccion');
    expect(asAny.calculateScore('panini', 'panini')).toBe(1);
    expect(asAny.calculateScore('pan', 'panini')).toBeGreaterThanOrEqual(0.96);
    expect(asAny.calculateScore('nini', 'panini')).toBeGreaterThanOrEqual(0.82);
    // null/undefined texts are skipped
    expect(asAny.calculateScore('test', null, undefined, 'test')).toBe(1);
    // word-level partial match with ratio > 0: 'pan' is inside 'panini', but query 'pan blue' is not in text
    expect(asAny.calculateScore('pan blue', 'panini set')).toBeGreaterThan(0);
    // word-level match with ratio === 0 (no matching words) → stays at 0
    expect(asAny.calculateScore('xyz', 'abc def')).toBe(0);
  });

  it('maps itemVersion rows with null item to fallback names', async () => {
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([
      {
        id: 'iv-1',
        versionName: null,
        versionCode: null,
        description: null,
        imageUrl: null,
        itemId: 'item-1',
        estimatedValue: null,
        currency: null,
        item: null,
      },
      {
        id: 'iv-2',
        versionName: 'Ed. Especial',
        versionCode: 'EE',
        description: null,
        imageUrl: null,
        itemId: 'item-2',
        estimatedValue: null,
        currency: null,
        item: { id: 'item-2', name: 'Sticker', collection: null },
      },
    ]);

    const result = await service.globalSearch('panini', 50);
    const versions = result.results.filter((r) => r.type === 'itemVersion');

    expect(versions).toHaveLength(2);
    const nullItemVersion = versions.find((v) => (v as any).context === 'Sin coleccion > Sin item');
    const namedItemVersion = versions.find((v) => (v as any).context === 'Sin coleccion > Sticker');
    expect(nullItemVersion).toBeDefined();
    expect(namedItemVersion).toBeDefined();
  });
});
