-- Sync all Item.metadata.collectionYear values with canonical Collection.year
-- This updates missing, empty, or mismatched values to ensure consistency.

UPDATE "Item" i
SET metadata = jsonb_set(
  COALESCE(i.metadata, '{}'::jsonb),
  '{collectionYear}',
  to_jsonb(c."year"),
  true
)
FROM "Collection" c
WHERE i."collectionId" = c.id
  AND c."year" IS NOT NULL
  AND (
    i.metadata IS NULL
    OR NOT (i.metadata ? 'collectionYear')
    OR COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') = ''
    OR (i.metadata->>'collectionYear') IS DISTINCT FROM c."year"::text
  );
