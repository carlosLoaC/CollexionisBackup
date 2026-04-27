import { GovernanceSuggestionStatus } from '@collexionis/lib/enums';
import { BadRequestException } from '@nestjs/common';
import { assertGovernanceSuggestionTransition } from './governance-state-machine.util';

describe('governance-state-machine', () => {
  it('allows valid transitions', () => {
    expect(() =>
      assertGovernanceSuggestionTransition(
        GovernanceSuggestionStatus.OPEN,
        GovernanceSuggestionStatus.PENDING_COMMUNITY,
      ),
    ).not.toThrow();

    expect(() =>
      assertGovernanceSuggestionTransition(
        GovernanceSuggestionStatus.PENDING_SYSTEM,
        GovernanceSuggestionStatus.PENDING_EXPERT,
      ),
    ).not.toThrow();

    expect(() =>
      assertGovernanceSuggestionTransition(
        GovernanceSuggestionStatus.PENDING_EXPERT,
        GovernanceSuggestionStatus.APPROVED,
      ),
    ).not.toThrow();
  });

  it('rejects invalid transitions', () => {
    expect(() =>
      assertGovernanceSuggestionTransition(
        GovernanceSuggestionStatus.APPROVED,
        GovernanceSuggestionStatus.PENDING_SYSTEM,
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      assertGovernanceSuggestionTransition(
        GovernanceSuggestionStatus.CANCELLED,
        GovernanceSuggestionStatus.OPEN,
      ),
    ).toThrow(BadRequestException);
  });
});