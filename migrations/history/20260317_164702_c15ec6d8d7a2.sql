-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- ==========================================================================
-- GOVERNANCE MODULE - SQL Migration
-- Ejecuta: pnpm migration
-- ==========================================================================

-- Create ENUMS for Governance Module
CREATE TYPE "GovernanceEntityType" AS ENUM (
  'COLLECTION',
  'ITEM',
  'ITEM_VERSION',
  'PUBLISHER',
  'COLLECTION_TYPE',
  'COLLECTION_TAG'
);

CREATE TYPE "GovernanceVoteType" AS ENUM (
  'APPROVE',
  'REJECT'
);

CREATE TYPE "GovernanceSuggestionStatus" AS ENUM (
  'OPEN',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED'
);

CREATE TYPE "NotificationType" AS ENUM (
  'SUGGESTION_CREATED',
  'VOTE_RECEIVED',
  'SUGGESTION_CLOSED',
  'SUGGESTION_APPROVED',
  'SUGGESTION_REJECTED',
  'CHANGE_APPLIED'
);

CREATE TYPE "NotificationStatus" AS ENUM (
  'UNREAD',
  'READ',
  'ARCHIVED'
);

-- ==========================================================================
-- GovernanceSuggestion Table
-- Central table for all suggestions across the platform
-- ==========================================================================

CREATE TABLE "GovernanceSuggestion" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "entityType" "GovernanceEntityType" NOT NULL,
  "tableName" VARCHAR(100) NOT NULL,
  "fieldName" VARCHAR(100) NOT NULL,
  "entityId" UUID NOT NULL,
  "oldValue" TEXT,
  "newValue" TEXT,
  "proposedBy" UUID NOT NULL,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP WITH TIME ZONE,
  status "GovernanceSuggestionStatus" DEFAULT 'OPEN',
  "votesApprove" INTEGER DEFAULT 0,
  "votesReject" INTEGER DEFAULT 0,
  "reasonRejection" TEXT,
  "appliedAt" TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_governance_suggestion_entity_type ON "GovernanceSuggestion"("entityType");
CREATE INDEX idx_governance_suggestion_entity_id ON "GovernanceSuggestion"("entityId");
CREATE INDEX idx_governance_suggestion_proposed_by ON "GovernanceSuggestion"("proposedBy");
CREATE INDEX idx_governance_suggestion_status ON "GovernanceSuggestion"(status);
CREATE INDEX idx_governance_suggestion_created_at ON "GovernanceSuggestion"("createdAt");

-- ==========================================================================
-- GovernanceSuggestionVote Table
-- Votes from users on open suggestions
-- ==========================================================================

CREATE TABLE "GovernanceSuggestionVote" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "suggestionId" UUID NOT NULL REFERENCES "GovernanceSuggestion"(id) ON DELETE CASCADE,
  "voterId" UUID NOT NULL,
  "voteType" "GovernanceVoteType" NOT NULL,
  reasoning TEXT,
  "votedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("suggestionId", "voterId")
);

CREATE INDEX idx_governance_vote_suggestion_id ON "GovernanceSuggestionVote"("suggestionId");
CREATE INDEX idx_governance_vote_voter_id ON "GovernanceSuggestionVote"("voterId");
CREATE INDEX idx_governance_vote_type ON "GovernanceSuggestionVote"("voteType");

-- ==========================================================================
-- GovernanceNotification Table
-- Notifications sent to users about suggestions
-- ==========================================================================

CREATE TABLE "GovernanceNotification" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "suggestionId" UUID NOT NULL REFERENCES "GovernanceSuggestion"(id) ON DELETE CASCADE,
  "recipientId" UUID NOT NULL,
  type "NotificationType" NOT NULL,
  status "NotificationStatus" DEFAULT 'UNREAD',
  title VARCHAR(255) NOT NULL,
  body TEXT,
  "actionUrl" VARCHAR(500),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP WITH TIME ZONE,
  "archivedAt" TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_governance_notification_suggestion_id ON "GovernanceNotification"("suggestionId");
CREATE INDEX idx_governance_notification_recipient_id ON "GovernanceNotification"("recipientId");
CREATE INDEX idx_governance_notification_status ON "GovernanceNotification"(status);
CREATE INDEX idx_governance_notification_created_at ON "GovernanceNotification"("createdAt");
CREATE INDEX idx_governance_notification_type ON "GovernanceNotification"(type);

-- ==========================================================================
-- GovernanceAuditLog Table
-- Audit trail for all suggestion operations
-- ==========================================================================

CREATE TABLE "GovernanceAuditLog" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "suggestionId" UUID NOT NULL REFERENCES "GovernanceSuggestion"(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  actor UUID NOT NULL,
  details TEXT,
  "timestamp" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_governance_audit_log_suggestion_id ON "GovernanceAuditLog"("suggestionId");
CREATE INDEX idx_governance_audit_log_actor ON "GovernanceAuditLog"(actor);
CREATE INDEX idx_governance_audit_log_timestamp ON "GovernanceAuditLog"("timestamp");

-- ==========================================================================
-- End of Governance Module Migration
-- ==========================================================================
