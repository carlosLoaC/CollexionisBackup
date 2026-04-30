import { BadRequestException } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import {
  assertWikiSuggestionTransition,
  resolveWikiCreationStateFromSimilarity,
} from '../../src/wiki_suggestions/wiki-template-state-machine.util';

describe('wiki-template-state-machine.util', () => {
  it('allows valid transitions', () => {
    expect(() => assertWikiSuggestionTransition(SuggestionStatus.PENDING, SuggestionStatus.APPROVED)).not.toThrow();
    expect(() => assertWikiSuggestionTransition(SuggestionStatus.SYSTEM_REVIEW, SuggestionStatus.MERGED)).not.toThrow();
  });

  it('throws on invalid transitions', () => {
    expect(() => assertWikiSuggestionTransition(SuggestionStatus.MERGED, SuggestionStatus.APPROVED)).toThrow(
      BadRequestException,
    );
  });

  it('maps similarity decisions to creation states', () => {
    expect(resolveWikiCreationStateFromSimilarity(SuggestionStatus.APPROVED)).toEqual(
      expect.objectContaining({ status: SuggestionStatus.APPROVED, reason: 'SIMILARITY_AUTO_APPROVE' }),
    );
    expect(resolveWikiCreationStateFromSimilarity(SuggestionStatus.PUBLISHER_REVIEW)).toEqual(
      expect.objectContaining({ status: SuggestionStatus.PUBLISHER_REVIEW, reason: 'SIMILARITY_PUBLISHER_REVIEW' }),
    );
    expect(resolveWikiCreationStateFromSimilarity(SuggestionStatus.COMMUNITY_VOTING)).toEqual(
      expect.objectContaining({ status: SuggestionStatus.COMMUNITY_VOTING, reason: 'SIMILARITY_COMMUNITY_VOTE' }),
    );
    expect(resolveWikiCreationStateFromSimilarity(SuggestionStatus.SYSTEM_REVIEW)).toEqual(
      expect.objectContaining({ status: SuggestionStatus.SYSTEM_REVIEW, reason: 'SIMILARITY_SYSTEM_REVIEW' }),
    );
    expect(resolveWikiCreationStateFromSimilarity(SuggestionStatus.REJECTED)).toEqual(
      expect.objectContaining({ status: SuggestionStatus.SYSTEM_REVIEW, reason: 'SIMILARITY_SYSTEM_REVIEW' }),
    );
  });
});
