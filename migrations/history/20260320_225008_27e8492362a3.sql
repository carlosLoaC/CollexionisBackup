-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

DO $$
BEGIN
	IF to_regclass('public."userprofile"') IS NOT NULL
		 AND to_regclass('public."UserProfile"') IS NULL THEN
		ALTER TABLE "userprofile" RENAME TO "UserProfile";
	ELSIF to_regclass('public."Profile"') IS NOT NULL
				AND to_regclass('public."UserProfile"') IS NULL THEN
		ALTER TABLE "Profile" RENAME TO "UserProfile";
	END IF;
END $$;

DO $$
BEGIN
	IF to_regclass('public."userprofile_authUserId_key"') IS NOT NULL
		 AND to_regclass('public."UserProfile_authUserId_key"') IS NULL THEN
		ALTER INDEX "userprofile_authUserId_key" RENAME TO "UserProfile_authUserId_key";
	ELSIF to_regclass('public."Profile_authUserId_key"') IS NOT NULL
				AND to_regclass('public."UserProfile_authUserId_key"') IS NULL THEN
		ALTER INDEX "Profile_authUserId_key" RENAME TO "UserProfile_authUserId_key";
	END IF;

	IF to_regclass('public."userprofile_username_key"') IS NOT NULL
		 AND to_regclass('public."UserProfile_username_key"') IS NULL THEN
		ALTER INDEX "userprofile_username_key" RENAME TO "UserProfile_username_key";
	ELSIF to_regclass('public."Profile_username_key"') IS NOT NULL
				AND to_regclass('public."UserProfile_username_key"') IS NULL THEN
		ALTER INDEX "Profile_username_key" RENAME TO "UserProfile_username_key";
	END IF;
END $$;
