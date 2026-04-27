-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- ============================================================================
-- RENAME GOVERNANCE TABLES TO CENTRALIZED NAMES
-- GovernanceSuggestion        -> Suggestion
-- GovernanceSuggestionVote    -> SuggestionVote
-- GovernanceNotification      -> Notification
-- ============================================================================

DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'GovernanceSuggestion')
		 AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Suggestion') THEN
		EXECUTE 'ALTER TABLE "GovernanceSuggestion" RENAME TO "Suggestion"';
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'GovernanceSuggestionVote')
		 AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'SuggestionVote') THEN
		EXECUTE 'ALTER TABLE "GovernanceSuggestionVote" RENAME TO "SuggestionVote"';
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'GovernanceNotification')
		 AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Notification') THEN
		EXECUTE 'ALTER TABLE "GovernanceNotification" RENAME TO "Notification"';
	END IF;

END $$;

-- ============================================================================
-- 20260319_000000 · Push Token registry
-- ============================================================================

CREATE TABLE IF NOT EXISTS "PushToken" (
  "id"        TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
  "actorId"   TEXT        NOT NULL,
  "token"     TEXT        NOT NULL,
  "platform"  TEXT        NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "PushToken_pkey"      PRIMARY KEY ("id"),
  CONSTRAINT "PushToken_token_key" UNIQUE ("token")
);

CREATE INDEX IF NOT EXISTS "PushToken_actorId_idx" ON "PushToken" ("actorId");
