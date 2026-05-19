-- Verification script for Item.metadata.collectionYear sync
-- Safe to run multiple times. Read-only checks only.

-- 1) Global counts
SELECT
  COUNT(*) AS total_items,
  COUNT(*) FILTER (WHERE c."year" IS NOT NULL) AS items_with_collection_year,
  COUNT(*) FILTER (
    WHERE c."year" IS NOT NULL
      AND i.metadata IS NOT NULL
      AND (i.metadata ? 'collectionYear')
      AND COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') <> ''
  ) AS items_with_metadata_collection_year,
  COUNT(*) FILTER (
    WHERE c."year" IS NOT NULL
      AND (
        i.metadata IS NULL
        OR NOT (i.metadata ? 'collectionYear')
        OR COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') = ''
      )
  ) AS missing_collection_year_in_metadata,
  COUNT(*) FILTER (
    WHERE c."year" IS NOT NULL
      AND i.metadata IS NOT NULL
      AND (i.metadata ? 'collectionYear')
      AND COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') <> ''
      AND (i.metadata->>'collectionYear') IS DISTINCT FROM c."year"::text
  ) AS mismatched_collection_year_in_metadata
FROM "Item" i
LEFT JOIN "Collection" c ON c.id = i."collectionId";

-- 2) Sample rows still missing metadata.collectionYear (if any)
SELECT
  i.id AS item_id,
  i."collectionId" AS collection_id,
  c."year" AS canonical_collection_year,
  i.metadata
FROM "Item" i
JOIN "Collection" c ON c.id = i."collectionId"
WHERE c."year" IS NOT NULL
  AND (
    i.metadata IS NULL
    OR NOT (i.metadata ? 'collectionYear')
    OR COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') = ''
  )
ORDER BY i.id
LIMIT 50;

-- 3) Sample rows still mismatched vs canonical collection year (if any)
SELECT
  i.id AS item_id,
  i."collectionId" AS collection_id,
  c."year" AS canonical_collection_year,
  i.metadata->>'collectionYear' AS metadata_collection_year,
  i.metadata
FROM "Item" i
JOIN "Collection" c ON c.id = i."collectionId"
WHERE c."year" IS NOT NULL
  AND i.metadata IS NOT NULL
  AND (i.metadata ? 'collectionYear')
  AND COALESCE(NULLIF(i.metadata->>'collectionYear', ''), '') <> ''
  AND (i.metadata->>'collectionYear') IS DISTINCT FROM c."year"::text
ORDER BY i.id
LIMIT 50;
