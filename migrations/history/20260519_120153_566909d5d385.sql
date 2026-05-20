-- ============================================================================
-- Phase B — Distinct-owner counters (Item / ItemVersion / Collection.totalOwners)
-- 2026-05-19
--
-- Goal: keep rarity calculation O(1) per inventory mutation by maintaining
-- distinct-owner counts atomically inside the same Prisma transaction that
-- mutates UserItem / UserItemVersion. This removes 4–8 groupBy queries per
-- inventory write and resurrects three columns that were dead (always 0).
--
-- Two write paths exist for ownership:
--   - Base item ownership   = UserItem
--   - Variant ownership     = UserItemVersion (canonical for variants)
--
-- Definitions (rarity-aligned):
--   Item.totalOwners        = COUNT(DISTINCT UserId) over UserItem rows
--                             with Status NOT IN ('Pending','Inactive').
--   ItemVersion.totalOwners = COUNT(DISTINCT UserId) over UserItemVersion
--                             rows with Status NOT IN ('Pending','Inactive').
--   Collection.totalOwners  = COUNT(DISTINCT UserId) across the UNION of
--                                UserItem rows (Item.collectionId) and
--                                UserItemVersion rows (ItemVersion.itemId →
--                                Item.collectionId), counted status only.
--
-- The "counted status" predicate matches the existing `inv_useritem_counters`
-- trigger (migration 2026-05-06 233826), so semantics stay consistent.
-- ============================================================================

-- ============================================================================
-- 1) Backfill ----------------------------------------------------------------
-- ============================================================================

UPDATE "Item"        SET "totalOwners" = 0;
UPDATE "ItemVersion" SET "totalOwners" = 0;
UPDATE "Collection"  SET "totalOwners" = 0;

WITH agg AS (
  SELECT "ItemId" AS id, COUNT(DISTINCT "UserId")::int AS n
  FROM "UserItem"
  WHERE "Status" NOT IN ('Pending','Inactive')
  GROUP BY "ItemId"
)
UPDATE "Item" i SET "totalOwners" = agg.n FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT "ItemVersionId" AS id, COUNT(DISTINCT "UserId")::int AS n
  FROM "UserItemVersion"
  WHERE "Status" NOT IN ('Pending','Inactive')
  GROUP BY "ItemVersionId"
)
UPDATE "ItemVersion" iv SET "totalOwners" = agg.n FROM agg WHERE iv.id = agg.id;

WITH owners AS (
  SELECT i."collectionId" AS id, ui."UserId" AS uid
  FROM "UserItem" ui
  JOIN "Item" i ON i.id = ui."ItemId"
  WHERE ui."Status" NOT IN ('Pending','Inactive')
  UNION
  SELECT i."collectionId" AS id, uiv."UserId" AS uid
  FROM "UserItemVersion" uiv
  JOIN "ItemVersion" iv ON iv.id = uiv."ItemVersionId"
  JOIN "Item" i ON i.id = iv."itemId"
  WHERE uiv."Status" NOT IN ('Pending','Inactive')
),
agg AS (
  SELECT id, COUNT(*)::int AS n FROM owners GROUP BY id
)
UPDATE "Collection" c SET "totalOwners" = agg.n FROM agg WHERE c.id = agg.id;

-- ============================================================================
-- 2) Top-level helper — does this user still own anything in the collection,
--    across BOTH write paths?
-- ============================================================================
CREATE OR REPLACE FUNCTION inv_user_owns_in_collection(
  p_user_id       TEXT,
  p_collection_id TEXT
) RETURNS BOOLEAN AS $fn$
BEGIN
  IF p_collection_id IS NULL OR p_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "UserItem" ui
    JOIN "Item" i ON i.id = ui."ItemId"
    WHERE ui."UserId" = p_user_id
      AND i."collectionId" = p_collection_id
      AND ui."Status" NOT IN ('Pending','Inactive')
  ) THEN
    RETURN TRUE;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "UserItemVersion" uiv
    JOIN "ItemVersion" iv ON iv.id = uiv."ItemVersionId"
    JOIN "Item" i ON i.id = iv."itemId"
    WHERE uiv."UserId" = p_user_id
      AND i."collectionId" = p_collection_id
      AND uiv."Status" NOT IN ('Pending','Inactive')
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$fn$ LANGUAGE plpgsql;

-- ============================================================================
-- 3) Top-level helper — apply one UserItem (user,item) transition.
-- ============================================================================
CREATE OR REPLACE FUNCTION inv_useritem_apply_owner_delta(
  p_user_id   TEXT,
  p_item_id   TEXT,
  p_old       BOOLEAN,
  p_new       BOOLEAN
) RETURNS VOID AS $fn$
DECLARE
  v_collection_id TEXT;
  v_item_count    INT;
BEGIN
  IF p_old = p_new THEN RETURN; END IF;

  SELECT i."collectionId" INTO v_collection_id FROM "Item" i WHERE i.id = p_item_id;

  SELECT COUNT(*) INTO v_item_count
  FROM "UserItem"
  WHERE "UserId" = p_user_id
    AND "ItemId" = p_item_id
    AND "Status" NOT IN ('Pending','Inactive');

  IF p_new AND v_item_count = 1 THEN
    UPDATE "Item" SET "totalOwners" = "totalOwners" + 1 WHERE id = p_item_id;
  ELSIF (NOT p_new) AND v_item_count = 0 THEN
    UPDATE "Item" SET "totalOwners" = GREATEST("totalOwners" - 1, 0) WHERE id = p_item_id;
  END IF;

  IF v_collection_id IS NULL THEN RETURN; END IF;

  IF p_new AND v_item_count = 1 THEN
    -- New base-item ownership: collection gains a distinct owner only if the
    -- user had no other counted ownership in the collection.
    IF NOT EXISTS (
      SELECT 1
      FROM "UserItem" ui2
      JOIN "Item" i2 ON i2.id = ui2."ItemId"
      WHERE ui2."UserId" = p_user_id
        AND i2."collectionId" = v_collection_id
        AND ui2."ItemId" <> p_item_id
        AND ui2."Status" NOT IN ('Pending','Inactive')
    ) AND NOT EXISTS (
      SELECT 1
      FROM "UserItemVersion" uiv
      JOIN "ItemVersion" iv ON iv.id = uiv."ItemVersionId"
      JOIN "Item" i3 ON i3.id = iv."itemId"
      WHERE uiv."UserId" = p_user_id
        AND i3."collectionId" = v_collection_id
        AND uiv."Status" NOT IN ('Pending','Inactive')
    ) THEN
      UPDATE "Collection" SET "totalOwners" = "totalOwners" + 1 WHERE id = v_collection_id;
    END IF;
  ELSIF (NOT p_new) AND v_item_count = 0 THEN
    IF NOT inv_user_owns_in_collection(p_user_id, v_collection_id) THEN
      UPDATE "Collection" SET "totalOwners" = GREATEST("totalOwners" - 1, 0) WHERE id = v_collection_id;
    END IF;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

-- ============================================================================
-- 4) Top-level helper — apply one UserItemVersion (user, item_version) transition.
-- ============================================================================
CREATE OR REPLACE FUNCTION inv_useritemversion_apply_owner_delta(
  p_user_id   TEXT,
  p_iv_id     TEXT,
  p_old       BOOLEAN,
  p_new       BOOLEAN
) RETURNS VOID AS $fn$
DECLARE
  v_collection_id TEXT;
  v_iv_count      INT;
BEGIN
  IF p_old = p_new THEN RETURN; END IF;

  SELECT i."collectionId"
    INTO v_collection_id
    FROM "ItemVersion" iv
    JOIN "Item" i ON i.id = iv."itemId"
    WHERE iv.id = p_iv_id;

  SELECT COUNT(*) INTO v_iv_count
  FROM "UserItemVersion"
  WHERE "UserId" = p_user_id
    AND "ItemVersionId" = p_iv_id
    AND "Status" NOT IN ('Pending','Inactive');

  IF p_new AND v_iv_count = 1 THEN
    UPDATE "ItemVersion" SET "totalOwners" = "totalOwners" + 1 WHERE id = p_iv_id;
  ELSIF (NOT p_new) AND v_iv_count = 0 THEN
    UPDATE "ItemVersion" SET "totalOwners" = GREATEST("totalOwners" - 1, 0) WHERE id = p_iv_id;
  END IF;

  IF v_collection_id IS NULL THEN RETURN; END IF;

  IF p_new AND v_iv_count = 1 THEN
    IF NOT EXISTS (
      SELECT 1
      FROM "UserItem" ui
      JOIN "Item" i ON i.id = ui."ItemId"
      WHERE ui."UserId" = p_user_id
        AND i."collectionId" = v_collection_id
        AND ui."Status" NOT IN ('Pending','Inactive')
    ) AND NOT EXISTS (
      SELECT 1
      FROM "UserItemVersion" uiv2
      JOIN "ItemVersion" iv2 ON iv2.id = uiv2."ItemVersionId"
      JOIN "Item" i2 ON i2.id = iv2."itemId"
      WHERE uiv2."UserId" = p_user_id
        AND i2."collectionId" = v_collection_id
        AND uiv2."ItemVersionId" <> p_iv_id
        AND uiv2."Status" NOT IN ('Pending','Inactive')
    ) THEN
      UPDATE "Collection" SET "totalOwners" = "totalOwners" + 1 WHERE id = v_collection_id;
    END IF;
  ELSIF (NOT p_new) AND v_iv_count = 0 THEN
    IF NOT inv_user_owns_in_collection(p_user_id, v_collection_id) THEN
      UPDATE "Collection" SET "totalOwners" = GREATEST("totalOwners" - 1, 0) WHERE id = v_collection_id;
    END IF;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

-- ============================================================================
-- 5) UserItem trigger
-- ============================================================================
CREATE OR REPLACE FUNCTION inv_useritem_owners() RETURNS TRIGGER AS $fn$
DECLARE
  old_counted BOOLEAN;
  new_counted BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    new_counted := NEW."Status" NOT IN ('Pending','Inactive');
    PERFORM inv_useritem_apply_owner_delta(NEW."UserId", NEW."ItemId", false, new_counted);
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    old_counted := OLD."Status" NOT IN ('Pending','Inactive');
    PERFORM inv_useritem_apply_owner_delta(OLD."UserId", OLD."ItemId", old_counted, false);
    RETURN OLD;

  ELSE -- UPDATE
    old_counted := OLD."Status" NOT IN ('Pending','Inactive');
    new_counted := NEW."Status" NOT IN ('Pending','Inactive');

    IF (OLD."UserId", OLD."ItemId") IS DISTINCT FROM (NEW."UserId", NEW."ItemId") THEN
      PERFORM inv_useritem_apply_owner_delta(OLD."UserId", OLD."ItemId", old_counted, false);
      PERFORM inv_useritem_apply_owner_delta(NEW."UserId", NEW."ItemId", false, new_counted);
      RETURN NEW;
    END IF;

    PERFORM inv_useritem_apply_owner_delta(NEW."UserId", NEW."ItemId", old_counted, new_counted);
    RETURN NEW;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_inv_useritem_owners ON "UserItem";
CREATE TRIGGER trg_inv_useritem_owners
AFTER INSERT OR UPDATE OR DELETE ON "UserItem"
FOR EACH ROW EXECUTE FUNCTION inv_useritem_owners();

-- ============================================================================
-- 6) UserItemVersion trigger
-- ============================================================================
CREATE OR REPLACE FUNCTION inv_useritemversion_owners() RETURNS TRIGGER AS $fn$
DECLARE
  old_counted BOOLEAN;
  new_counted BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    new_counted := NEW."Status" NOT IN ('Pending','Inactive');
    PERFORM inv_useritemversion_apply_owner_delta(NEW."UserId", NEW."ItemVersionId", false, new_counted);
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    old_counted := OLD."Status" NOT IN ('Pending','Inactive');
    PERFORM inv_useritemversion_apply_owner_delta(OLD."UserId", OLD."ItemVersionId", old_counted, false);
    RETURN OLD;

  ELSE -- UPDATE
    old_counted := OLD."Status" NOT IN ('Pending','Inactive');
    new_counted := NEW."Status" NOT IN ('Pending','Inactive');

    IF (OLD."UserId", OLD."ItemVersionId") IS DISTINCT FROM (NEW."UserId", NEW."ItemVersionId") THEN
      PERFORM inv_useritemversion_apply_owner_delta(OLD."UserId", OLD."ItemVersionId", old_counted, false);
      PERFORM inv_useritemversion_apply_owner_delta(NEW."UserId", NEW."ItemVersionId", false, new_counted);
      RETURN NEW;
    END IF;

    PERFORM inv_useritemversion_apply_owner_delta(NEW."UserId", NEW."ItemVersionId", old_counted, new_counted);
    RETURN NEW;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_inv_useritemversion_owners ON "UserItemVersion";
CREATE TRIGGER trg_inv_useritemversion_owners
AFTER INSERT OR UPDATE OR DELETE ON "UserItemVersion"
FOR EACH ROW EXECUTE FUNCTION inv_useritemversion_owners();
