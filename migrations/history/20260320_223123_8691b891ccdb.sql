-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- =====================================================================
-- Governance: nuevos estados del ciclo completo de sugerencias
-- =====================================================================
ALTER TYPE "GovernanceSuggestionStatus" ADD VALUE IF NOT EXISTS 'PENDING_PUBLISHER';
ALTER TYPE "GovernanceSuggestionStatus" ADD VALUE IF NOT EXISTS 'PENDING_COMMUNITY';
ALTER TYPE "GovernanceSuggestionStatus" ADD VALUE IF NOT EXISTS 'PENDING_SYSTEM';
ALTER TYPE "GovernanceSuggestionStatus" ADD VALUE IF NOT EXISTS 'PENDING_EXPERT';

-- =====================================================================
-- Governance: nuevos tipos de notificación para el ciclo completo
-- =====================================================================
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PUBLISHER_REVIEW_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUGGESTION_MOVED_TO_COMMUNITY';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUGGESTION_ESCALATED_SYSTEM';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUGGESTION_ESCALATED_EXPERT';

-- =====================================================================
-- Profile: renombrar tabla física a userprofile
-- =====================================================================
DO $$
BEGIN
	IF to_regclass('public."Profile"') IS NOT NULL
		 AND to_regclass('public."userprofile"') IS NULL THEN
		ALTER TABLE "Profile" RENAME TO "userprofile";
	END IF;
END $$;

DO $$
BEGIN
	IF to_regclass('public."Profile_authUserId_key"') IS NOT NULL
		 AND to_regclass('public."userprofile_authUserId_key"') IS NULL THEN
		ALTER INDEX "Profile_authUserId_key" RENAME TO "userprofile_authUserId_key";
	END IF;

	IF to_regclass('public."Profile_username_key"') IS NOT NULL
		 AND to_regclass('public."userprofile_username_key"') IS NULL THEN
		ALTER INDEX "Profile_username_key" RENAME TO "userprofile_username_key";
	END IF;
END $$;
