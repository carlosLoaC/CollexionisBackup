import { MetadataType, SuggestionStatus } from '@collexionis/lib/prisma-client';

jest.mock('../../src/algorithms/system-settings.util', () => ({
  getSimilarityThresholds: jest.fn(),
}));

jest.mock('../../src/wiki_suggestions/suggestion-similarity.util', () => ({
  evaluateSuggestionSimilarity: jest.fn(),
  rankDocumentsByQuerySimilarity: jest.fn(),
}));

jest.mock('../../src/wiki_suggestions/wiki-template-state-machine.util', () => ({
  resolveWikiCreationStateFromSimilarity: jest.fn(),
}));

import { getSimilarityThresholds } from '../../src/algorithms/system-settings.util';
import {
  evaluateSuggestionSimilarity,
  rankDocumentsByQuerySimilarity,
} from '../../src/wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../../src/wiki_suggestions/wiki-template-state-machine.util';
import { CollectionTypeService } from '../../src/collection_type/collection_type.services';

describe('CollectionTypeService', () => {
  const prisma = {
    collectionType: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  let service: CollectionTypeService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CollectionTypeService(prisma as never);

    (getSimilarityThresholds as jest.Mock).mockResolvedValue({ block: 0.9, review: 0.7 });
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({ decision: 'APPROVE', matches: [] });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: SuggestionStatus.APPROVED });
  });

  it('findAll and findById delegate to prisma', async () => {
    prisma.collectionType.findMany.mockResolvedValue([{ id: 'ct1' }]);
    prisma.collectionType.findUnique.mockResolvedValue({ id: 'ct1' });

    await expect(service.findAll()).resolves.toEqual([{ id: 'ct1' }]);
    await expect(service.findById('ct1')).resolves.toEqual({ id: 'ct1' });
  });

  it('create maps metadataType and persists suggestion fields', async () => {
    prisma.collectionType.findMany.mockResolvedValue([]);
    prisma.collectionType.create.mockResolvedValue({ id: 'ct-new' });

    const result = await service.create({
      name: 'Cards',
      metadataType: 'trading-cards',
      metadataSchema: { league: 'NBA' },
    }, 'actor-1');

    expect(prisma.collectionType.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: 'cards',
          metadataType: MetadataType.TRADING_CARDS,
          metadataSchema: { league: 'NBA' },
          suggestedBy: 'actor-1',
          suggestionStatus: SuggestionStatus.APPROVED,
        }),
      }),
    );
    expect(result).toEqual({ id: 'ct-new' });
  });

  it('create falls back metadataType to OTHER and supports explicit slug', async () => {
    prisma.collectionType.findMany.mockResolvedValue([{ id: 'existing' }]);
    prisma.collectionType.create.mockResolvedValue({ id: 'ct2' });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: SuggestionStatus.PENDING });

    await service.create({
      name: 'Unknown Type',
      slug: 'custom-type',
      metadataType: 'unsupported-kind',
    });

    expect(prisma.collectionType.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: 'custom-type',
          metadataType: MetadataType.OTHER,
          suggestionStatus: SuggestionStatus.PENDING,
          approvedAt: null,
        }),
      }),
    );
  });

  it('update and delete delegate to prisma', async () => {
    prisma.collectionType.update.mockResolvedValue({ id: 'ct1', name: 'Updated' });
    prisma.collectionType.delete.mockResolvedValue({ id: 'ct1' });

    await expect(service.update('ct1', { name: 'Updated' })).resolves.toEqual({ id: 'ct1', name: 'Updated' });
    await expect(service.delete('ct1')).resolves.toEqual({ id: 'ct1' });
  });

  it('search returns empty set when no types exist', async () => {
    prisma.collectionType.findMany.mockResolvedValue([]);

    await expect(service.search('album')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
        highestScore: 0,
      }),
    );
  });

  it('search returns ranked matches and allowCreate false on high similarity', async () => {
    prisma.collectionType.findMany.mockResolvedValue([{ id: 'ct1', name: 'Album' }]);
    (rankDocumentsByQuerySimilarity as jest.Mock).mockReturnValue([
      { id: 'ct1', name: 'Album', similarity_score: 0.92 },
    ]);

    const result = await service.search('album');

    expect(result).toEqual(
      expect.objectContaining({
        allowCreate: false,
        highestScore: 0.92,
      }),
    );
  });

  it('search handles db errors gracefully', async () => {
    prisma.collectionType.findMany.mockRejectedValue(new Error('db down'));

    await expect(service.search('album')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
      }),
    );
  });

  it('private helpers provide deterministic output', () => {
    const asAny = service as any;

    expect(asAny.generateSlug('  Trading  Cards!  ')).toBe('trading-cards');

    const basic = asAny.basicSearchTypes(
      [
        { id: 'a', name: 'Album' },
        { id: 'b', name: 'Box Set' },
      ],
      'album',
    );

    expect(basic).toEqual(
      expect.objectContaining({
        allowCreate: false,
        highestScore: 1,
      }),
    );
    expect(basic.results[0]).toEqual(expect.objectContaining({ id: 'a' }));
  });
});
