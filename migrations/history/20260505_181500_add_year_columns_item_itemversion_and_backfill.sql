-- Add explicit year columns to Item and ItemVersion and backfill from canonical parents.
-- Item.year mirrors Collection.year
-- ItemVersion.year mirrors Item.year (fallback Collection.year)

ALTER TABLE "Item"
  ADD COLUMN IF NOT EXISTS "year" INTEGER;

ALTER TABLE "ItemVersion"
  ADD COLUMN IF NOT EXISTS "year" INTEGER;

-- Backfill Item.year from Collection.year when missing or mismatched.
UPDATE "Item" i
SET "year" = c."year"
FROM "Collection" c
WHERE i."collectionId" = c.id
  AND c."year" IS NOT NULL
  AND i."year" IS DISTINCT FROM c."year";

-- Backfill ItemVersion.year from Item.year (fallback Collection.year) when missing or mismatched.
UPDATE "ItemVersion" iv
SET "year" = COALESCE(i."year", c."year")
FROM "Item" i
LEFT JOIN "Collection" c ON c.id = i."collectionId"
WHERE iv."itemId" = i.id
  AND COALESCE(i."year", c."year") IS NOT NULL
  AND iv."year" IS DISTINCT FROM COALESCE(i."year", c."year");
