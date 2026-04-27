import { GovernanceSuggestionStatus } from '@collexionis/lib/enums';
import { BadRequestException } from '@nestjs/common';

type GovernanceStatus = GovernanceSuggestionStatus;

const ALLOWED_TRANSITIONS: Readonly<Record<GovernanceStatus, ReadonlySet<GovernanceStatus>>> = {
  [GovernanceSuggestionStatus.OPEN]: new Set([
    GovernanceSuggestionStatus.PENDING_PUBLISHER,
    GovernanceSuggestionStatus.PENDING_COMMUNITY,
    GovernanceSuggestionStatus.PENDING_SYSTEM,
    GovernanceSuggestionStatus.APPROVED,
    GovernanceSuggestionStatus.REJECTED,
  ]),
  [GovernanceSuggestionStatus.PENDING_PUBLISHER]: new Set([
    GovernanceSuggestionStatus.APPROVED,
    GovernanceSuggestionStatus.REJECTED,
    GovernanceSuggestionStatus.PENDING_COMMUNITY,
    GovernanceSuggestionStatus.PENDING_SYSTEM,
  ]),
  [GovernanceSuggestionStatus.PENDING_COMMUNITY]: new Set([
    GovernanceSuggestionStatus.APPROVED,
    GovernanceSuggestionStatus.REJECTED,
    GovernanceSuggestionStatus.PENDING_SYSTEM,
  ]),
  [GovernanceSuggestionStatus.PENDING_SYSTEM]: new Set([
    GovernanceSuggestionStatus.APPROVED,
    GovernanceSuggestionStatus.REJECTED,
    GovernanceSuggestionStatus.PENDING_EXPERT,
  ]),
  [GovernanceSuggestionStatus.PENDING_EXPERT]: new Set([
    GovernanceSuggestionStatus.APPROVED,
    GovernanceSuggestionStatus.REJECTED,
  ]),
  [GovernanceSuggestionStatus.EXPIRED]: new Set([]),
  [GovernanceSuggestionStatus.CANCELLED]: new Set([]),
  [GovernanceSuggestionStatus.APPROVED]: new Set([]),
  [GovernanceSuggestionStatus.REJECTED]: new Set([]),
};

export function assertGovernanceSuggestionTransition(
  from: GovernanceSuggestionStatus,
  to: GovernanceSuggestionStatus,
): void {
  const allowed = ALLOWED_TRANSITIONS[from as GovernanceStatus];
  if (!allowed || !allowed.has(to as GovernanceStatus)) {
    throw new BadRequestException(`Invalid governance suggestion transition: ${from} -> ${to}`);
  }
}