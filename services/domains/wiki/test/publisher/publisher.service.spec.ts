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
import { PublisherService } from '../../src/publisher/publisher.service';

describe('PublisherService', () => {
  const prisma = {
    publisher: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    organization: {
      create: jest.fn(),
    },
  };

  let service: PublisherService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PublisherService(prisma as never);

    (getSimilarityThresholds as jest.Mock).mockResolvedValue({
      block: 0.9,
      review: 0.7,
    });
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({
      decision: 'APPROVE',
      matches: [],
    });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({
      status: SuggestionStatus.APPROVED,
    });
  });

  it('findAll returns publishers ordered with collection count', async () => {
    prisma.publisher.findMany.mockResolvedValue([{ id: 'p1' }]);

    await expect(service.findAll()).resolves.toEqual([{ id: 'p1' }]);
    expect(prisma.publisher.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { name: 'asc' },
      }),
    );
  });

  it('findById returns publisher with collections and count', async () => {
    prisma.publisher.findUnique.mockResolvedValue({ id: 'p1', name: 'Panini' });

    await expect(service.findById('p1')).resolves.toEqual({ id: 'p1', name: 'Panini' });
    expect(prisma.publisher.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p1' },
      }),
    );
  });

  it('create creates organization when organizationId is missing', async () => {
    prisma.publisher.findMany.mockResolvedValue([]);
    prisma.organization.create.mockResolvedValue({ id: 'org-1' });
    prisma.publisher.create.mockResolvedValue({ id: 'pub-1' });

    const result = await service.create({
      name: 'Panini',
      foundedYear: '1970',
    }, 'actor-1');

    expect(prisma.organization.create).toHaveBeenCalled();
    expect(prisma.publisher.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-1',
          suggestedBy: 'actor-1',
          suggestionStatus: SuggestionStatus.APPROVED,
          foundedYear: 1970,
        }),
      }),
    );
    expect(result).toEqual({ id: 'pub-1' });
  });

  it('create reuses provided organizationId', async () => {
    prisma.publisher.findMany.mockResolvedValue([{ id: 'existing' }]);
    prisma.publisher.create.mockResolvedValue({ id: 'pub-2' });

    await service.create({
      organizationId: 'org-existing',
      name: 'Topps',
      foundedYear: 1938,
    });

    expect(prisma.organization.create).not.toHaveBeenCalled();
    expect(prisma.publisher.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-existing',
          foundedYear: 1938,
        }),
      }),
    );
  });

  it('search returns ranked results and allowCreate false when high similarity', async () => {
    prisma.publisher.findMany.mockResolvedValue([{ id: 'p1', name: 'Panini' }]);
    (rankDocumentsByQuerySimilarity as jest.Mock).mockReturnValue([
      { id: 'p1', name: 'Panini', similarity_score: 0.82 },
    ]);

    const result = await service.search('pani');

    expect(result).toEqual(
      expect.objectContaining({
        allowCreate: false,
        highestScore: 0.82,
      }),
    );
  });

  it('search returns empty result when no publishers', async () => {
    prisma.publisher.findMany.mockResolvedValue([]);

    await expect(service.search('anything')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
      }),
    );
  });

  it('search handles database errors gracefully', async () => {
    prisma.publisher.findMany.mockRejectedValue(new Error('db down'));

    await expect(service.search('panic')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        results: [],
        highestScore: 0,
      }),
    );
  });

  it('basicSearchPublishers scores exact and partial matches', () => {
    const result = (service as any).basicSearchPublishers(
      [
        { id: 'p1', name: 'Panini' },
        { id: 'p2', name: 'Topps' },
      ],
      'panini',
    );

    expect(result.highestScore).toBe(1);
    expect(result.allowCreate).toBe(false);
    expect(result.results[0].id).toBe('p1');
  });

  it('generateSlug normalizes noisy names', () => {
    expect((service as any).generateSlug('  Panini *** Cards  ')).toBe('panini-cards');
  });

  it('update and delete delegate to prisma', async () => {
    prisma.publisher.update.mockResolvedValue({ id: 'p1', name: 'Panini v2' });
    prisma.publisher.delete.mockResolvedValue({ id: 'p1' });

    await expect(service.update('p1', { name: 'Panini v2' })).resolves.toEqual({ id: 'p1', name: 'Panini v2' });
    await expect(service.delete('p1')).resolves.toEqual({ id: 'p1' });
  });
});
