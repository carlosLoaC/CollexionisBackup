import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import {
  evaluateSuggestionSimilarity,
  rankDocumentsByQuerySimilarity,
} from '../../src/wiki_suggestions/suggestion-similarity.util';

describe('suggestion-similarity.util', () => {
  it('auto-approves when there are no existing candidates', async () => {
    const result = await evaluateSuggestionSimilarity({ name: 'Panini' }, []);

    expect(result).toEqual(
      expect.objectContaining({
        highestScore: 0,
        autoApprove: true,
        decision: SuggestionStatus.APPROVED,
      }),
    );
  });

  it('returns ranked similarity matches with threshold-based decision', async () => {
    const result = await evaluateSuggestionSimilarity(
      { name: 'Panini World Cup 2026', year: 2026 },
      [
        {
          id: '1',
          name: 'Panini WC 2026',
          data: { name: 'Panini World Cup 2026', year: 2026 },
        },
        {
          id: '2',
          name: 'Topps 2026',
          data: { name: 'Topps Baseball 2026', year: 2026 },
        },
      ],
      {
        autoApproveMax: 0.2,
        publisherReviewMin: 0.4,
        communityVotingMin: 0.7,
      },
    );

    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0]).toEqual(
      expect.objectContaining({
        entityId: '1',
        reason: expect.stringMatching(/high_similarity|low_similarity/),
      }),
    );
    expect(result.highestScore).toBeGreaterThan(0);
    expect(Object.values(SuggestionStatus)).toContain(result.decision);
  });

  it('ranks query/documents by similarity and sorts descending', () => {
    const rows = [
      { id: '1', name: 'Panini', text: 'Panini Qatar sticker album' },
      { id: '2', name: 'Topps', text: 'Topps baseball chrome set' },
    ];

    const ranked = rankDocumentsByQuerySimilarity('panini sticker album', rows, (row) => row.text);

    expect(ranked).toHaveLength(2);
    expect(ranked[0].id).toBe('1');
    expect(ranked[0].similarity_score).toBeGreaterThanOrEqual(ranked[1].similarity_score);
  });

  it('returns empty rank when query is blank', () => {
    const ranked = rankDocumentsByQuerySimilarity('   ', [{ id: '1', text: 'abc' }], (row) => row.text);
    expect(ranked).toEqual([]);
  });
});
