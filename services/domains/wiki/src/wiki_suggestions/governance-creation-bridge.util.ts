import { Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceSuggestionStatus, GovernanceEntityType } from '@collexionis/lib/enums';

const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';
const SUGGESTIONS_ENDPOINT = '/api/governance/suggestions';

const logger = new Logger('GovernanceCreationBridge');

/**
 * Map the wiki creation state (SuggestionStatus from the similarity engine)
 * to the corresponding governance Suggestion status used by the voting and
 * escalation lifecycle.
 *
 * Returns null when the wiki state does not require a governance row (e.g.
 * auto-approved creations).
 */
export function mapWikiCreationToGovernanceStatus(
  wikiStatus: SuggestionStatus,
): GovernanceSuggestionStatus | null {
  switch (wikiStatus) {
    case SuggestionStatus.PUBLISHER_REVIEW:
      return GovernanceSuggestionStatus.PENDING_PUBLISHER;
    case SuggestionStatus.COMMUNITY_VOTING:
      return GovernanceSuggestionStatus.PENDING_COMMUNITY;
    case SuggestionStatus.SYSTEM_REVIEW:
      return GovernanceSuggestionStatus.PENDING_SYSTEM;
    default:
      return null;
  }
}

/**
 * Synthetic FieldName used to mark a Suggestion row as a "creation"
 * suggestion (the entire entity was just created and is pending review).
 * Governance handlers for apply/reject branch on this sentinel value.
 */
export const CREATION_FIELD_NAME = '__create__';

export interface RegisterCreationSuggestionInput {
  entityType: GovernanceEntityType;
  tableName: string;
  entityId: string;
  /** Human readable label for audit/notifications (e.g. entity name). */
  newValue?: string | null;
  /** Wiki creation state from similarity engine. */
  wikiStatus: SuggestionStatus;
  /** UUID of the user that proposed the creation. Required by governance. */
  actorId?: string | null;
  /** Optional extra payload metadata. */
  extra?: Record<string, unknown>;
}

/**
 * Fire-and-forget POST that registers a creation suggestion in governance so
 * the wiki entity participates in voting/escalation lifecycle. Never throws:
 * any failure is logged and swallowed to keep wiki creation resilient.
 */
export async function registerCreationSuggestionWithGovernance(
  input: RegisterCreationSuggestionInput,
): Promise<void> {
  const targetStatus = mapWikiCreationToGovernanceStatus(input.wikiStatus);
  if (!targetStatus) return; // APPROVED or PENDING → no governance row needed
  if (!input.actorId) {
    logger.warn(
      `Skipping creation suggestion for ${input.entityType}:${input.entityId} (no actorId)`,
    );
    return;
  }

  const body = {
    EntityType: input.entityType,
    TableName: input.tableName,
    FieldName: CREATION_FIELD_NAME,
    EntityId: input.entityId,
    OldValue: undefined,
    NewValue: input.newValue ? String(input.newValue).slice(0, 5000) : undefined,
    Payload: {
      operation: 'CREATE',
      targetStatus,
      ...(input.extra || {}),
    },
  };

  try {
    const response = await fetch(`${GOVERNANCE_URL}${SUGGESTIONS_ENDPOINT}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Actor-Id': input.actorId,
      },
      // Render cold-start safe (~60s wake) for inter-service call.
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => '');
      logger.warn(
        `Governance creation suggestion failed for ${input.entityType}:${input.entityId} (${response.status})${details ? ` ${details}` : ''}`,
      );
    }
  } catch (err) {
    logger.warn(
      `Governance creation suggestion error for ${input.entityType}:${input.entityId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
