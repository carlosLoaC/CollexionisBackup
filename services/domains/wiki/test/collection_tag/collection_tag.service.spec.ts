import { SuggestionStatus } from '@collexionis/lib/prisma-client';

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
import { CollectionTagService } from '../../src/collection_tag/collection_tag.services';

describe('CollectionTagService', () => {
  const prisma = {
    collectionTag: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  let service: CollectionTagService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CollectionTagService(prisma as never);

    (getSimilarityThresholds as jest.Mock).mockResolvedValue({ block: 0.9, review: 0.7 });
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({ decision: 'APPROVE', matches: [] });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: SuggestionStatus.APPROVED });
  });

  it('findAll and findById delegate to prisma', async () => {
    prisma.collectionTag.findMany.mockResolvedValue([{ id: 't1' }]);
    prisma.collectionTag.findUnique.mockResolvedValue({ id: 't1' });

    await expect(service.findAll()).resolves.toEqual([{ id: 't1' }]);
    await expect(service.findById('t1')).resolves.toEqual({ id: 't1' });
  });

  it('create persists with similarity metadata and generated slug', async () => {
    prisma.collectionTag.findMany.mockResolvedValue([]);
    prisma.collectionTag.create.mockResolvedValue({ id: 't-new' });

    const result = await service.create({
      name: 'Rookie Cards',
      description: 'Top rookie-related tags',
      collectionTypeId: 'ct1',
    }, 'actor-1');

    expect(prisma.collectionTag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { collectionTypeId: 'ct1' } }),
    );
    expect(prisma.collectionTag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: 'rookie-cards',
          suggestedBy: 'actor-1',
          suggestionStatus: SuggestionStatus.APPROVED,
        }),
      }),
    );
    expect(result).toEqual({ id: 't-new' });
  });

  it('create respects explicit slug and non-approved suggestion status', async () => {
    prisma.collectionTag.findMany.mockResolvedValue([{ id: 'existing' }]);
    prisma.collectionTag.create.mockResolvedValue({ id: 't-new-2' });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: SuggestionStatus.PENDING });

    await service.create({
      name: 'Legends',
      slug: 'custom-legends',
    });

    expect(prisma.collectionTag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: 'custom-legends',
          suggestionStatus: SuggestionStatus.PENDING,
          approvedAt: null,
        }),
      }),
    );
  });

  it('update and delete delegate to prisma', async () => {
    prisma.collectionTag.update.mockResolvedValue({ id: 't1', name: 'Updated' });
    prisma.collectionTag.delete.mockResolvedValue({ id: 't1' });

    await expect(service.update('t1', { name: 'Updated' })).resolves.toEqual({ id: 't1', name: 'Updated' });
    await expect(service.delete('t1')).resolves.toEqual({ id: 't1' });
  });

  it('search returns empty set when no tags exist', async () => {
    prisma.collectionTag.findMany.mockResolvedValue([]);

    const result = await service.search('rookie', 'ct1');

    expect(prisma.collectionTag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { collectionTypeId: 'ct1' } }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
        highestScore: 0,
      }),
    );
  });

  it('search returns ranked results and blocks create when score is high', async () => {
    prisma.collectionTag.findMany.mockResolvedValue([{ id: 't1', name: 'Rookie' }]);
    (rankDocumentsByQuerySimilarity as jest.Mock).mockReturnValue([
      { id: 't1', name: 'Rookie', similarity_score: 0.77 },
    ]);

    const result = await service.search('rookie');

    expect(result).toEqual(
      expect.objectContaining({
        allowCreate: false,
        highestScore: 0.77,
      }),
    );
  });

  it('search handles prisma errors gracefully', async () => {
    prisma.collectionTag.findMany.mockRejectedValue(new Error('db down'));

    await expect(service.search('rookie')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
      }),
    );
  });

  it('private helpers provide deterministic output', () => {
    const asAny = service as any;

    expect(asAny.generateSlug('  Rookie  Stars!  ')).toBe('rookie-stars');

    const basic = asAny.basicSearchTags(
      [
        { id: 'a', name: 'Rookie' },
        { id: 'b', name: 'Legends' },
      ],
      'rookie',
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
