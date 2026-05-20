-- One-shot rarity backfill. Mirrors CatalogStatsJob.runFullRaritySweep semantics.
-- Assumes Item.totalOwners, ItemVersion.totalOwners, Collection.totalOwners are
-- already populated by the trigger migration.
--
-- Thresholds (lib/inventory):
--   MYTHIC < 0.001, LEGENDARY < 0.01, EPIC < 0.05, RARE < 0.15, UNCOMMON < 0.35, else COMMON
--   abundanceFloor: avg ≥ 5 → 0.5 ; ≥ 3 → 0.35 ; ≥ 2 → 0.15 ; else 0
--   MIN_SAMPLE_COLLECTORS = 5

BEGIN;

-- ---------------------------------------------------------------------------
-- Helpers (session-local)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.fn_abundance_floor(avg_copies DOUBLE PRECISION)
RETURNS DOUBLE PRECISION LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN avg_copies >= 5 THEN 0.5
    WHEN avg_copies >= 3 THEN 0.35
    WHEN avg_copies >= 2 THEN 0.15
    ELSE 0
  END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.fn_prob_to_rarity(score DOUBLE PRECISION)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN score < 0.001 THEN 'mythic'
    WHEN score < 0.01  THEN 'legendary'
    WHEN score < 0.05  THEN 'epic'
    WHEN score < 0.15  THEN 'rare'
    WHEN score < 0.35  THEN 'uncommon'
    ELSE 'common'
  END;
$$;

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
WITH col_item_count AS (
  SELECT "collectionId", COUNT(*)::int AS cnt FROM "Item" GROUP BY "collectionId"
),
calc AS (
  SELECT
    i.id,
    GREATEST(
      CASE
        WHEN COALESCE(c."totalOwners", 0) >= 5 THEN
          CASE WHEN c."totalOwners" > 0
               THEN i."totalOwners"::float / c."totalOwners"::float
               ELSE 0 END
        ELSE
          CASE WHEN cic.cnt > 0 THEN 1.0 / cic.cnt ELSE 1 END
      END,
      pg_temp.fn_abundance_floor(
        CASE WHEN i."totalOwners" > 0
             THEN i."totalCopiesReported"::float / i."totalOwners"::float
             ELSE 0 END
      )
    )::float AS score
  FROM "Item" i
  JOIN "Collection" c ON c.id = i."collectionId"
  LEFT JOIN col_item_count cic ON cic."collectionId" = i."collectionId"
)
UPDATE "Item" tgt
SET "rarityScore" = LEAST(calc.score, 1.0),
    "rarity" = pg_temp.fn_prob_to_rarity(calc.score)::"Rarity",
    "rarityScoreUpdatedAt" = NOW()
FROM calc
WHERE tgt.id = calc.id;

-- ---------------------------------------------------------------------------
-- ItemVersions
-- Denominator: Collection.totalOwners (UNION of UserItem + UserItemVersion).
-- ---------------------------------------------------------------------------
WITH iv_count_per_item AS (
  SELECT "itemId", COUNT(*)::int AS cnt FROM "ItemVersion" GROUP BY "itemId"
),
calc AS (
  SELECT
    iv.id,
    GREATEST(
      CASE
        WHEN COALESCE(c."totalOwners", 0) >= 5 THEN
          CASE WHEN c."totalOwners" > 0
               THEN iv."totalOwners"::float / c."totalOwners"::float
               ELSE 0 END
        ELSE
          CASE WHEN ivc.cnt > 0 THEN 1.0 / ivc.cnt ELSE 1 END
      END,
      pg_temp.fn_abundance_floor(
        CASE WHEN iv."totalOwners" > 0
             THEN COALESCE(iv."totalCopiesReported", 0)::float / iv."totalOwners"::float
             ELSE 0 END
      )
    )::float AS score
  FROM "ItemVersion" iv
  JOIN "Item" i ON i.id = iv."itemId"
  JOIN "Collection" c ON c.id = i."collectionId"
  LEFT JOIN iv_count_per_item ivc ON ivc."itemId" = iv."itemId"
)
UPDATE "ItemVersion" tgt
SET "rarityScore" = LEAST(calc.score, 1.0),
    "rarity" = pg_temp.fn_prob_to_rarity(calc.score)::"Rarity",
    "rarityScoreUpdatedAt" = NOW()
FROM calc
WHERE tgt.id = calc.id;

-- ---------------------------------------------------------------------------
-- Collections
-- ---------------------------------------------------------------------------
WITH global AS (
  SELECT COUNT(DISTINCT "UserId")::int AS n
  FROM "UserItem"
  WHERE "Status" NOT IN ('Pending','Inactive')
),
all_items AS (SELECT COUNT(*)::int AS n FROM "Item"),
col_item_count AS (
  SELECT "collectionId", COUNT(*)::int AS cnt FROM "Item" GROUP BY "collectionId"
),
calc AS (
  SELECT
    c.id,
    CASE
      WHEN (SELECT n FROM global) >= 5 THEN
        CASE
          WHEN (SELECT n FROM global) > 0
               AND c."totalOwners"::float / (SELECT n FROM global)::float > 0
            THEN c."totalOwners"::float / (SELECT n FROM global)::float
          ELSE
            CASE WHEN (SELECT n FROM all_items) > 0
                 THEN COALESCE(cic.cnt, 0)::float / (SELECT n FROM all_items)::float
                 ELSE 0.01 END
        END
      ELSE
        CASE WHEN (SELECT n FROM all_items) > 0
             THEN COALESCE(cic.cnt, 0)::float / (SELECT n FROM all_items)::float
             ELSE 1 END
    END::float AS score
  FROM "Collection" c
  LEFT JOIN col_item_count cic ON cic."collectionId" = c.id
)
UPDATE "Collection" tgt
SET "rarityScore" = LEAST(calc.score, 1.0),
    "rarity" = pg_temp.fn_prob_to_rarity(calc.score)::"Rarity",
    "rarityScoreUpdatedAt" = NOW()
FROM calc
WHERE tgt.id = calc.id;

-- ---------------------------------------------------------------------------
-- Collection tags
-- ---------------------------------------------------------------------------
WITH global AS (
  SELECT COUNT(DISTINCT "UserId")::int AS n
  FROM "UserItem"
  WHERE "Status" NOT IN ('Pending','Inactive')
),
tag_owners AS (
  -- Distinct collectors per tag, UNION over UserItem + UserItemVersion.
  SELECT col."collectionTagId" AS tag_id, COUNT(DISTINCT u_uid) AS n
  FROM (
    SELECT ui."UserId" AS u_uid, it."collectionId" AS col_id
      FROM "UserItem" ui
      JOIN "Item" it ON it.id = ui."ItemId"
      WHERE ui."Status" NOT IN ('Pending','Inactive')
    UNION
    SELECT uiv."UserId" AS u_uid, it."collectionId" AS col_id
      FROM "UserItemVersion" uiv
      JOIN "ItemVersion" iv ON iv.id = uiv."ItemVersionId"
      JOIN "Item" it ON it.id = iv."itemId"
      WHERE uiv."Status" NOT IN ('Pending','Inactive')
  ) u
  JOIN "Collection" col ON col.id = u.col_id
  WHERE col."collectionTagId" IS NOT NULL
  GROUP BY col."collectionTagId"
),
all_cols AS (SELECT COUNT(*)::int AS n FROM "Collection"),
tag_col_count AS (
  SELECT "collectionTagId" AS tag_id, COUNT(*)::int AS cnt
  FROM "Collection"
  WHERE "collectionTagId" IS NOT NULL
  GROUP BY "collectionTagId"
),
calc AS (
  SELECT
    t.id,
    CASE
      WHEN (SELECT n FROM global) >= 5 THEN
        CASE WHEN (SELECT n FROM global) > 0
             THEN COALESCE(tow.n, 0)::float / (SELECT n FROM global)::float
             ELSE 0 END
      ELSE
        CASE WHEN (SELECT n FROM all_cols) > 0
             THEN COALESCE(tcc.cnt, 0)::float / (SELECT n FROM all_cols)::float
             ELSE 1 END
    END::float AS score
  FROM "CollectionTag" t
  LEFT JOIN tag_owners tow ON tow.tag_id = t.id
  LEFT JOIN tag_col_count tcc ON tcc.tag_id = t.id
)
UPDATE "CollectionTag" tgt
SET "rarityScore" = LEAST(calc.score, 1.0),
    "rarity" = pg_temp.fn_prob_to_rarity(calc.score)::"Rarity"
FROM calc
WHERE tgt.id = calc.id;

COMMIT;

-- Quick verification snapshot
SELECT 'Item' AS lvl, "rarity", COUNT(*) FROM "Item" GROUP BY "rarity"
UNION ALL
SELECT 'ItemVersion', "rarity", COUNT(*) FROM "ItemVersion" GROUP BY "rarity"
UNION ALL
SELECT 'Collection', "rarity", COUNT(*) FROM "Collection" GROUP BY "rarity"
UNION ALL
SELECT 'CollectionTag', "rarity", COUNT(*) FROM "CollectionTag" GROUP BY "rarity"
ORDER BY lvl, "rarity";
