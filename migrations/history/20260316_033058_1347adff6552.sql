-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- ==============================================
-- User deletion integrity hardening
-- - Keep wiki templates (Collection/Item/ItemVersion) as canonical data
-- - Cascade only user-owned inventory rows
-- ==============================================

-- 1) ItemVersion.suggestedBy must allow SetNull when Actor is deleted.
ALTER TABLE "ItemVersion"
	ALTER COLUMN "suggestedBy" DROP NOT NULL;

DO $$
DECLARE
	fk_name text;
BEGIN
	SELECT c.conname
		INTO fk_name
	FROM pg_constraint c
	JOIN pg_class t ON t.oid = c.conrelid
	JOIN pg_namespace n ON n.oid = t.relnamespace
	JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
	WHERE c.contype = 'f'
		AND n.nspname = current_schema()
		AND t.relname = 'ItemVersion'
		AND array_length(c.conkey, 1) = 1
		AND a.attname = 'suggestedBy';

	IF fk_name IS NOT NULL THEN
		EXECUTE format('ALTER TABLE "ItemVersion" DROP CONSTRAINT %I', fk_name);
	END IF;

	ALTER TABLE "ItemVersion"
		ADD CONSTRAINT "ItemVersion_suggestedBy_fkey"
		FOREIGN KEY ("suggestedBy")
		REFERENCES "Actor"("id")
		ON UPDATE CASCADE
		ON DELETE SET NULL;
END $$;

-- 2) Deleting an Actor must delete only inventory ownership rows.
DO $$
DECLARE
	fk_name text;
BEGIN
	SELECT c.conname
		INTO fk_name
	FROM pg_constraint c
	JOIN pg_class t ON t.oid = c.conrelid
	JOIN pg_namespace n ON n.oid = t.relnamespace
	JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
	WHERE c.contype = 'f'
		AND n.nspname = current_schema()
		AND t.relname = 'UserCollection'
		AND array_length(c.conkey, 1) = 1
		AND a.attname = 'UserId';

	IF fk_name IS NOT NULL THEN
		EXECUTE format('ALTER TABLE "UserCollection" DROP CONSTRAINT %I', fk_name);
	END IF;

	ALTER TABLE "UserCollection"
		ADD CONSTRAINT "UserCollection_UserId_fkey"
		FOREIGN KEY ("UserId")
		REFERENCES "Actor"("id")
		ON UPDATE CASCADE
		ON DELETE CASCADE;
END $$;

DO $$
DECLARE
	fk_name text;
BEGIN
	SELECT c.conname
		INTO fk_name
	FROM pg_constraint c
	JOIN pg_class t ON t.oid = c.conrelid
	JOIN pg_namespace n ON n.oid = t.relnamespace
	JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
	WHERE c.contype = 'f'
		AND n.nspname = current_schema()
		AND t.relname = 'UserItem'
		AND array_length(c.conkey, 1) = 1
		AND a.attname = 'UserId';

	IF fk_name IS NOT NULL THEN
		EXECUTE format('ALTER TABLE "UserItem" DROP CONSTRAINT %I', fk_name);
	END IF;

	ALTER TABLE "UserItem"
		ADD CONSTRAINT "UserItem_UserId_fkey"
		FOREIGN KEY ("UserId")
		REFERENCES "Actor"("id")
		ON UPDATE CASCADE
		ON DELETE CASCADE;
END $$;

DO $$
DECLARE
	fk_name text;
BEGIN
	SELECT c.conname
		INTO fk_name
	FROM pg_constraint c
	JOIN pg_class t ON t.oid = c.conrelid
	JOIN pg_namespace n ON n.oid = t.relnamespace
	JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
	WHERE c.contype = 'f'
		AND n.nspname = current_schema()
		AND t.relname = 'UserItemVersion'
		AND array_length(c.conkey, 1) = 1
		AND a.attname = 'UserId';

	IF fk_name IS NOT NULL THEN
		EXECUTE format('ALTER TABLE "UserItemVersion" DROP CONSTRAINT %I', fk_name);
	END IF;

	ALTER TABLE "UserItemVersion"
		ADD CONSTRAINT "UserItemVersion_UserId_fkey"
		FOREIGN KEY ("UserId")
		REFERENCES "Actor"("id")
		ON UPDATE CASCADE
		ON DELETE CASCADE;
END $$;

-- 3) Deleting Profile must delete UserSettings.
DO $$
DECLARE
	fk_name text;
BEGIN
	SELECT c.conname
		INTO fk_name
	FROM pg_constraint c
	JOIN pg_class t ON t.oid = c.conrelid
	JOIN pg_namespace n ON n.oid = t.relnamespace
	JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
	WHERE c.contype = 'f'
		AND n.nspname = current_schema()
		AND t.relname = 'UserSettings'
		AND array_length(c.conkey, 1) = 1
		AND a.attname = 'profileId';

	IF fk_name IS NOT NULL THEN
		EXECUTE format('ALTER TABLE "UserSettings" DROP CONSTRAINT %I', fk_name);
	END IF;

	ALTER TABLE "UserSettings"
		ADD CONSTRAINT "UserSettings_profileId_fkey"
		FOREIGN KEY ("profileId")
		REFERENCES "Profile"("id")
		ON UPDATE CASCADE
		ON DELETE CASCADE;
END $$;
