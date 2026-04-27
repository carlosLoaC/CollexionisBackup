-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- Move locale/timezone from UserProfile to UserSettings (Profile/Settings boundary cleanup)
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "timezone" TEXT;

-- Backfill language/timezone into existing UserSettings rows from legacy UserProfile columns
UPDATE "UserSettings" us
SET
  "language" = COALESCE(NULLIF(us."language", ''), up."locale", us."language"),
  "timezone" = COALESCE(us."timezone", up."timezone")
FROM "UserProfile" up
WHERE us."profileId" = up."id"
  AND (up."locale" IS NOT NULL OR up."timezone" IS NOT NULL);

-- Create UserSettings rows for profiles missing one (carrying legacy locale/timezone forward)
INSERT INTO "UserSettings" ("id", "profileId", "language", "timezone", "theme", "notificationsEnabled", "preferredCurrency", "locationPrecision", "createdAt", "updatedAt")
SELECT gen_random_uuid(), up."id", COALESCE(up."locale", 'en'), up."timezone", 'SYSTEM', true, 'USD', 'off', NOW(), NOW()
FROM "UserProfile" up
LEFT JOIN "UserSettings" us ON us."profileId" = up."id"
WHERE us."id" IS NULL
  AND (up."locale" IS NOT NULL OR up."timezone" IS NOT NULL);

-- Drop legacy columns from UserProfile
ALTER TABLE "UserProfile" DROP COLUMN IF EXISTS "locale";
ALTER TABLE "UserProfile" DROP COLUMN IF EXISTS "timezone";

