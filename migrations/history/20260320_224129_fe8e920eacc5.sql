-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_type
		WHERE typname = 'WishlistTargetType'
	) THEN
		CREATE TYPE "WishlistTargetType" AS ENUM ('COLLECTION', 'ITEM', 'ITEM_VERSION');
	END IF;
END $$;

ALTER TABLE "Actor"
	ADD COLUMN IF NOT EXISTS "wishlistSlotsLimit" INTEGER,
	ADD COLUMN IF NOT EXISTS "wishlistSlotsUsed" INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
	IF to_regclass('public."WishlistItem"') IS NOT NULL
		 AND to_regclass('public."Wishlist"') IS NULL THEN
		ALTER TABLE "WishlistItem" RENAME TO "Wishlist";
	END IF;
END $$;

DO $$
BEGIN
	IF to_regclass('public."Wishlist"') IS NOT NULL THEN
		IF EXISTS (
			SELECT 1
			FROM information_schema.columns
			WHERE table_schema = 'public' AND table_name = 'Wishlist' AND column_name = 'UserId'
		) THEN
			ALTER TABLE "Wishlist" RENAME COLUMN "UserId" TO "ActorId";
		END IF;

		IF EXISTS (
			SELECT 1
			FROM information_schema.columns
			WHERE table_schema = 'public' AND table_name = 'Wishlist' AND column_name = 'ItemId'
		) THEN
			ALTER TABLE "Wishlist" RENAME COLUMN "ItemId" TO "TargetId";
		END IF;

		IF NOT EXISTS (
			SELECT 1
			FROM information_schema.columns
			WHERE table_schema = 'public' AND table_name = 'Wishlist' AND column_name = 'TargetType'
		) THEN
			ALTER TABLE "Wishlist" ADD COLUMN "TargetType" "WishlistTargetType";
		END IF;
	END IF;
END $$;

UPDATE "Wishlist"
SET "TargetType" = 'ITEM'
WHERE "TargetType" IS NULL;

ALTER TABLE "Wishlist"
	ALTER COLUMN "TargetType" SET NOT NULL;

ALTER TABLE "Wishlist"
	DROP CONSTRAINT IF EXISTS "Wishlist_ActorId_fkey";

ALTER TABLE "Wishlist"
	ADD CONSTRAINT "Wishlist_ActorId_fkey"
	FOREIGN KEY ("ActorId") REFERENCES "Actor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX IF EXISTS "WishlistItem_UserId_ItemId_key";
DROP INDEX IF EXISTS "WishlistItem_ItemId_idx";
DROP INDEX IF EXISTS "WishlistItem_UserId_idx";
DROP INDEX IF EXISTS "Wishlist_ActorId_TargetId_key";
DROP INDEX IF EXISTS "Wishlist_TargetId_idx";
DROP INDEX IF EXISTS "Wishlist_ActorId_idx";

CREATE UNIQUE INDEX IF NOT EXISTS "Wishlist_ActorId_TargetType_TargetId_key"
	ON "Wishlist"("ActorId", "TargetType", "TargetId");

CREATE INDEX IF NOT EXISTS "Wishlist_ActorId_idx"
	ON "Wishlist"("ActorId");

CREATE INDEX IF NOT EXISTS "Wishlist_TargetType_TargetId_idx"
	ON "Wishlist"("TargetType", "TargetId");

UPDATE "Actor" a
SET "wishlistSlotsUsed" = src.total
FROM (
	SELECT "ActorId", COUNT(*)::INTEGER AS total
	FROM "Wishlist"
	GROUP BY "ActorId"
) src
WHERE a."id" = src."ActorId";

UPDATE "Actor"
SET "wishlistSlotsUsed" = 0
WHERE "wishlistSlotsUsed" IS NULL;
