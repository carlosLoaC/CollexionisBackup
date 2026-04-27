-- Governance performance indexes (safe/idempotent)
-- Target: reduce latency in voting feed, suggestion lists, and vote history lookups.

CREATE INDEX IF NOT EXISTS idx_suggestion_status_createdat
ON "Suggestion" ("status", "createdAt");

CREATE INDEX IF NOT EXISTS idx_suggestion_proposedby_status_createdat
ON "Suggestion" ("proposedBy", "status", "createdAt");

CREATE INDEX IF NOT EXISTS idx_suggestion_entitytype_entityid_status_createdat
ON "Suggestion" ("entityType", "entityId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS idx_suggestionvote_voterid_votedat
ON "SuggestionVote" ("voterId", "votedAt");

-- Optional maintenance hint after creation in production windows:
-- ANALYZE "Suggestion";
-- ANALYZE "SuggestionVote";
