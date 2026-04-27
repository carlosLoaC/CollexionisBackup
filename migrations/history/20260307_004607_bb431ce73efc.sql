-- Limpieza de tablas no deseadas (si existen)
DROP TABLE IF EXISTS "ManualMigrationHistory";
DROP TABLE IF EXISTS "ManualMigration";
DROP TABLE IF EXISTS "manual migration";
DROP TABLE IF EXISTS "review";
DROP TABLE IF EXISTS "Review";

-- Profile/UserSettings: ubicación
ALTER TABLE "UserSettings"
	ADD COLUMN IF NOT EXISTS "locationPrecision" TEXT NOT NULL DEFAULT 'off',
	ADD COLUMN IF NOT EXISTS "lastLatitude" NUMERIC(9, 6),
	ADD COLUMN IF NOT EXISTS "lastLongitude" NUMERIC(9, 6),
	ADD COLUMN IF NOT EXISTS "lastLocationAccuracy" NUMERIC(8, 2),
	ADD COLUMN IF NOT EXISTS "lastLocationUpdatedAt" TIMESTAMPTZ;

-- Inventory ownership: moneda de creación
ALTER TABLE "UserCollection"
	ADD COLUMN IF NOT EXISTS "Currency" CHAR(3) NOT NULL DEFAULT 'USD';

ALTER TABLE "UserItem"
	ADD COLUMN IF NOT EXISTS "Currency" CHAR(3) NOT NULL DEFAULT 'USD';

ALTER TABLE "UserItemVersion"
	ADD COLUMN IF NOT EXISTS "Currency" CHAR(3) NOT NULL DEFAULT 'USD';
