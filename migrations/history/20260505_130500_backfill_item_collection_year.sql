-- Backfill Item.metadata.collectionYear from canonical Collection.year
-- Ensures legacy items expose consistent year context in downstream contracts.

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
  );
