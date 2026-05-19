-- ============================================================================
-- Phase A — Inventory live counters across catalog templates
-- 2026-05-06
--
-- Atomic O(1) counters maintained by inventory.domain on every UserItem
-- mutation and wishlist toggle. NEVER recomputed by scan after backfill.
--
-- Real schema notes:
--   * UserItem has NO Quantity column — each row = 1 copy.
--   * OwnershipStatus values: Pending, New, Active, Unclassified,
--     ForSale, ForTrade, ForAuction, Trading, Inactive.
--     "Reported copies" = NOT IN ('Pending','Inactive').
--   * Wishlist is polymorphic (TargetType + TargetId).
-- ============================================================================

-- 1) Add columns on Collection / Item / ItemVersion ---------------------------
ALTER TABLE "Collection"
  ADD COLUMN IF NOT EXISTS "totalCopiesReported"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForSaleCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForTradeCount"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForAuctionCount"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "wishlistCount"               INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "advisorTrackedCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalListingDurationSeconds" BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "closedListingsCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsCreatedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsRemovedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstListingAt"              TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastListingAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "firstDelistAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastDelistAt"                TIMESTAMP(3);

ALTER TABLE "Item"
  ADD COLUMN IF NOT EXISTS "totalCopiesReported"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForSaleCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForTradeCount"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForAuctionCount"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "wishlistCount"               INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "advisorTrackedCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalListingDurationSeconds" BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "closedListingsCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsCreatedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsRemovedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstListingAt"              TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastListingAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "firstDelistAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastDelistAt"                TIMESTAMP(3);

ALTER TABLE "ItemVersion"
  ADD COLUMN IF NOT EXISTS "totalCopiesReported"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForSaleCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForTradeCount"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsForAuctionCount"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "wishlistCount"               INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "advisorTrackedCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalListingDurationSeconds" BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "closedListingsCount"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsCreatedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listingsRemovedCount"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstListingAt"              TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastListingAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "firstDelistAt"               TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastDelistAt"                TIMESTAMP(3);

-- 2) Backfill totalCopiesReported (each active UserItem = 1 copy) ------------
WITH agg AS (
  SELECT "ItemVersionId" AS id, COUNT(*)::int AS n
  FROM "UserItem"
  WHERE "Status" NOT IN ('Pending','Inactive') AND "ItemVersionId" IS NOT NULL
  GROUP BY "ItemVersionId"
)
UPDATE "ItemVersion" iv SET "totalCopiesReported" = agg.n FROM agg WHERE iv.id = agg.id;

WITH agg AS (
  SELECT "ItemId" AS id, COUNT(*)::int AS n
  FROM "UserItem"
  WHERE "Status" NOT IN ('Pending','Inactive')
  GROUP BY "ItemId"
)
UPDATE "Item" i SET "totalCopiesReported" = agg.n FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT i."collectionId" AS id, COUNT(*)::int AS n
  FROM "UserItem" ui JOIN "Item" i ON i.id = ui."ItemId"
  WHERE ui."Status" NOT IN ('Pending','Inactive')
  GROUP BY i."collectionId"
)
UPDATE "Collection" c SET "totalCopiesReported" = agg.n FROM agg WHERE c.id = agg.id;

-- 3) Backfill listings by market type ----------------------------------------
WITH agg AS (
  SELECT "ItemVersionId" AS id,
    SUM(CASE WHEN "Status"='ForSale'    THEN 1 ELSE 0 END)::int AS s,
    SUM(CASE WHEN "Status"='ForTrade'   THEN 1 ELSE 0 END)::int AS t,
    SUM(CASE WHEN "Status"='ForAuction' THEN 1 ELSE 0 END)::int AS a
  FROM "UserItem"
  WHERE "ItemVersionId" IS NOT NULL
    AND "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "ItemVersionId"
)
UPDATE "ItemVersion" iv
SET "listingsForSaleCount"    = agg.s,
    "listingsForTradeCount"   = agg.t,
    "listingsForAuctionCount" = agg.a
FROM agg WHERE iv.id = agg.id;

WITH agg AS (
  SELECT "ItemId" AS id,
    SUM(CASE WHEN "Status"='ForSale'    THEN 1 ELSE 0 END)::int AS s,
    SUM(CASE WHEN "Status"='ForTrade'   THEN 1 ELSE 0 END)::int AS t,
    SUM(CASE WHEN "Status"='ForAuction' THEN 1 ELSE 0 END)::int AS a
  FROM "UserItem"
  WHERE "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "ItemId"
)
UPDATE "Item" i
SET "listingsForSaleCount"    = agg.s,
    "listingsForTradeCount"   = agg.t,
    "listingsForAuctionCount" = agg.a
FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT i."collectionId" AS id,
    SUM(CASE WHEN ui."Status"='ForSale'    THEN 1 ELSE 0 END)::int AS s,
    SUM(CASE WHEN ui."Status"='ForTrade'   THEN 1 ELSE 0 END)::int AS t,
    SUM(CASE WHEN ui."Status"='ForAuction' THEN 1 ELSE 0 END)::int AS a
  FROM "UserItem" ui JOIN "Item" i ON i.id = ui."ItemId"
  WHERE ui."Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY i."collectionId"
)
UPDATE "Collection" c
SET "listingsForSaleCount"    = agg.s,
    "listingsForTradeCount"   = agg.t,
    "listingsForAuctionCount" = agg.a
FROM agg WHERE c.id = agg.id;

-- 4) Backfill wishlistCount (Wishlist polymorphic) ---------------------------
WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'ITEM_VERSION' GROUP BY "TargetId"
)
UPDATE "ItemVersion" iv SET "wishlistCount" = agg.n FROM agg WHERE iv.id = agg.id;

WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'ITEM' GROUP BY "TargetId"
)
UPDATE "Item" i SET "wishlistCount" = agg.n FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'COLLECTION' GROUP BY "TargetId"
)
UPDATE "Collection" c SET "wishlistCount" = agg.n FROM agg WHERE c.id = agg.id;

-- 5) Backfill advisorTrackedCount (TrackerEnabled=true) ----------------------
WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'ITEM_VERSION' AND "TrackerEnabled" = true
  GROUP BY "TargetId"
)
UPDATE "ItemVersion" iv SET "advisorTrackedCount" = agg.n FROM agg WHERE iv.id = agg.id;

WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'ITEM' AND "TrackerEnabled" = true
  GROUP BY "TargetId"
)
UPDATE "Item" i SET "advisorTrackedCount" = agg.n FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT "TargetId" AS id, COUNT(*)::int AS n
  FROM "Wishlist" WHERE "TargetType" = 'COLLECTION' AND "TrackerEnabled" = true
  GROUP BY "TargetId"
)
UPDATE "Collection" c SET "advisorTrackedCount" = agg.n FROM agg WHERE c.id = agg.id;

-- 6) Backfill firstListingAt / lastListingAt (currently-listed items) --------
WITH agg AS (
  SELECT "ItemVersionId" AS id,
    MIN(COALESCE("ListedAt","UpdatedAt")) AS first_at,
    MAX(COALESCE("ListedAt","UpdatedAt")) AS last_at
  FROM "UserItem"
  WHERE "ItemVersionId" IS NOT NULL
    AND "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "ItemVersionId"
)
UPDATE "ItemVersion" iv
SET "firstListingAt" = agg.first_at, "lastListingAt" = agg.last_at
FROM agg WHERE iv.id = agg.id;

WITH agg AS (
  SELECT "ItemId" AS id,
    MIN(COALESCE("ListedAt","UpdatedAt")) AS first_at,
    MAX(COALESCE("ListedAt","UpdatedAt")) AS last_at
  FROM "UserItem"
  WHERE "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "ItemId"
)
UPDATE "Item" i
SET "firstListingAt" = agg.first_at, "lastListingAt" = agg.last_at
FROM agg WHERE i.id = agg.id;

WITH agg AS (
  SELECT i."collectionId" AS id,
    MIN(COALESCE(ui."ListedAt",ui."UpdatedAt")) AS first_at,
    MAX(COALESCE(ui."ListedAt",ui."UpdatedAt")) AS last_at
  FROM "UserItem" ui JOIN "Item" i ON i.id = ui."ItemId"
  WHERE ui."Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY i."collectionId"
)
UPDATE "Collection" c
SET "firstListingAt" = agg.first_at, "lastListingAt" = agg.last_at
FROM agg WHERE c.id = agg.id;

-- 7) listingsCreatedCount = current open listings (no history available) -----
UPDATE "ItemVersion"
  SET "listingsCreatedCount" = "listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount";
UPDATE "Item"
  SET "listingsCreatedCount" = "listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount";
UPDATE "Collection"
  SET "listingsCreatedCount" = "listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount";

-- ============================================================================
-- 8) TRIGGER FUNCTIONS — keep counters atomic on UserItem + Wishlist mutations
-- ============================================================================

-- 8.1 Helper: update the three catalog levels with the same delta.
CREATE OR REPLACE FUNCTION inv_apply_useritem_delta(
  p_item_id          TEXT,
  p_item_version_id  TEXT,
  d_copies           INTEGER,
  d_for_sale         INTEGER,
  d_for_trade        INTEGER,
  d_for_auction      INTEGER,
  d_listings_created INTEGER,
  d_listings_removed INTEGER,
  d_closed           INTEGER,
  d_duration_secs    BIGINT,
  ts_now             TIMESTAMP(3),
  set_first_listing  BOOLEAN,
  set_last_listing   BOOLEAN,
  set_first_delist   BOOLEAN,
  set_last_delist    BOOLEAN
) RETURNS VOID AS $fn$
DECLARE
  v_collection_id TEXT;
BEGIN
  IF p_item_version_id IS NOT NULL THEN
    UPDATE "ItemVersion" SET
      "totalCopiesReported"        = "totalCopiesReported"        + d_copies,
      "listingsForSaleCount"       = "listingsForSaleCount"       + d_for_sale,
      "listingsForTradeCount"      = "listingsForTradeCount"      + d_for_trade,
      "listingsForAuctionCount"    = "listingsForAuctionCount"    + d_for_auction,
      "listingsCreatedCount"       = "listingsCreatedCount"       + d_listings_created,
      "listingsRemovedCount"       = "listingsRemovedCount"       + d_listings_removed,
      "closedListingsCount"        = "closedListingsCount"        + d_closed,
      "totalListingDurationSeconds"= "totalListingDurationSeconds"+ d_duration_secs,
      "firstListingAt" = CASE WHEN set_first_listing AND "firstListingAt" IS NULL THEN ts_now ELSE "firstListingAt" END,
      "lastListingAt"  = CASE WHEN set_last_listing  THEN ts_now ELSE "lastListingAt"  END,
      "firstDelistAt"  = CASE WHEN set_first_delist  AND "firstDelistAt"  IS NULL THEN ts_now ELSE "firstDelistAt"  END,
      "lastDelistAt"   = CASE WHEN set_last_delist   THEN ts_now ELSE "lastDelistAt"   END
    WHERE id = p_item_version_id;
  END IF;

  UPDATE "Item" SET
    "totalCopiesReported"        = "totalCopiesReported"        + d_copies,
    "listingsForSaleCount"       = "listingsForSaleCount"       + d_for_sale,
    "listingsForTradeCount"      = "listingsForTradeCount"      + d_for_trade,
    "listingsForAuctionCount"    = "listingsForAuctionCount"    + d_for_auction,
    "listingsCreatedCount"       = "listingsCreatedCount"       + d_listings_created,
    "listingsRemovedCount"       = "listingsRemovedCount"       + d_listings_removed,
    "closedListingsCount"        = "closedListingsCount"        + d_closed,
    "totalListingDurationSeconds"= "totalListingDurationSeconds"+ d_duration_secs,
    "firstListingAt" = CASE WHEN set_first_listing AND "firstListingAt" IS NULL THEN ts_now ELSE "firstListingAt" END,
    "lastListingAt"  = CASE WHEN set_last_listing  THEN ts_now ELSE "lastListingAt"  END,
    "firstDelistAt"  = CASE WHEN set_first_delist  AND "firstDelistAt"  IS NULL THEN ts_now ELSE "firstDelistAt"  END,
    "lastDelistAt"   = CASE WHEN set_last_delist   THEN ts_now ELSE "lastDelistAt"   END
  WHERE id = p_item_id
  RETURNING "collectionId" INTO v_collection_id;

  IF v_collection_id IS NOT NULL THEN
    UPDATE "Collection" SET
      "totalCopiesReported"        = "totalCopiesReported"        + d_copies,
      "listingsForSaleCount"       = "listingsForSaleCount"       + d_for_sale,
      "listingsForTradeCount"      = "listingsForTradeCount"      + d_for_trade,
      "listingsForAuctionCount"    = "listingsForAuctionCount"    + d_for_auction,
      "listingsCreatedCount"       = "listingsCreatedCount"       + d_listings_created,
      "listingsRemovedCount"       = "listingsRemovedCount"       + d_listings_removed,
      "closedListingsCount"        = "closedListingsCount"        + d_closed,
      "totalListingDurationSeconds"= "totalListingDurationSeconds"+ d_duration_secs,
      "firstListingAt" = CASE WHEN set_first_listing AND "firstListingAt" IS NULL THEN ts_now ELSE "firstListingAt" END,
      "lastListingAt"  = CASE WHEN set_last_listing  THEN ts_now ELSE "lastListingAt"  END,
      "firstDelistAt"  = CASE WHEN set_first_delist  AND "firstDelistAt"  IS NULL THEN ts_now ELSE "firstDelistAt"  END,
      "lastDelistAt"   = CASE WHEN set_last_delist   THEN ts_now ELSE "lastDelistAt"   END
    WHERE id = v_collection_id;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

-- 8.2 Trigger function: UserItem AFTER INSERT/UPDATE/DELETE -------------------
CREATE OR REPLACE FUNCTION inv_useritem_counters() RETURNS TRIGGER AS $fn$
DECLARE
  old_counts BOOLEAN;
  new_counts BOOLEAN;
  old_listing TEXT;
  new_listing TEXT;
  d_copies INT := 0;
  d_for_sale INT := 0;
  d_for_trade INT := 0;
  d_for_auction INT := 0;
  d_listings_created INT := 0;
  d_listings_removed INT := 0;
  d_closed INT := 0;
  d_duration_secs BIGINT := 0;
  set_first_listing BOOLEAN := false;
  set_last_listing  BOOLEAN := false;
  set_first_delist  BOOLEAN := false;
  set_last_delist   BOOLEAN := false;
  ts_now TIMESTAMP(3);
BEGIN
  ts_now := COALESCE(
    CASE WHEN TG_OP <> 'DELETE' THEN NEW."UpdatedAt" END,
    CASE WHEN TG_OP =  'DELETE' THEN OLD."UpdatedAt" END,
    NOW()
  );

  IF TG_OP = 'INSERT' THEN
    new_counts  := NEW."Status" NOT IN ('Pending','Inactive');
    new_listing := CASE WHEN NEW."Status" IN ('ForSale','ForTrade','ForAuction') THEN NEW."Status"::text ELSE NULL END;
    IF new_counts THEN d_copies := 1; END IF;
    IF new_listing IS NOT NULL THEN
      d_listings_created := 1; set_first_listing := true; set_last_listing := true;
      IF new_listing = 'ForSale'    THEN d_for_sale    := 1;
      ELSIF new_listing = 'ForTrade'   THEN d_for_trade   := 1;
      ELSIF new_listing = 'ForAuction' THEN d_for_auction := 1;
      END IF;
    END IF;
    PERFORM inv_apply_useritem_delta(
      NEW."ItemId", NEW."ItemVersionId",
      d_copies, d_for_sale, d_for_trade, d_for_auction,
      d_listings_created, d_listings_removed, d_closed, d_duration_secs,
      ts_now, set_first_listing, set_last_listing, set_first_delist, set_last_delist
    );
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    old_counts  := OLD."Status" NOT IN ('Pending','Inactive');
    old_listing := CASE WHEN OLD."Status" IN ('ForSale','ForTrade','ForAuction') THEN OLD."Status"::text ELSE NULL END;
    IF old_counts THEN d_copies := -1; END IF;
    IF old_listing IS NOT NULL THEN
      d_listings_removed := 1; d_closed := 1;
      set_first_delist := true; set_last_delist := true;
      IF OLD."ListedAt" IS NOT NULL THEN
        d_duration_secs := EXTRACT(EPOCH FROM (ts_now - OLD."ListedAt"))::bigint;
        IF d_duration_secs < 0 THEN d_duration_secs := 0; END IF;
      END IF;
      IF old_listing = 'ForSale'    THEN d_for_sale    := -1;
      ELSIF old_listing = 'ForTrade'   THEN d_for_trade   := -1;
      ELSIF old_listing = 'ForAuction' THEN d_for_auction := -1;
      END IF;
    END IF;
    PERFORM inv_apply_useritem_delta(
      OLD."ItemId", OLD."ItemVersionId",
      d_copies, d_for_sale, d_for_trade, d_for_auction,
      d_listings_created, d_listings_removed, d_closed, d_duration_secs,
      ts_now, set_first_listing, set_last_listing, set_first_delist, set_last_delist
    );
    RETURN OLD;

  ELSE -- UPDATE
    -- Re-keying the catalog target: split into delete-old + insert-new.
    IF (OLD."ItemId", OLD."ItemVersionId") IS DISTINCT FROM (NEW."ItemId", NEW."ItemVersionId") THEN
      old_counts  := OLD."Status" NOT IN ('Pending','Inactive');
      old_listing := CASE WHEN OLD."Status" IN ('ForSale','ForTrade','ForAuction') THEN OLD."Status"::text ELSE NULL END;
      d_copies := 0; d_for_sale := 0; d_for_trade := 0; d_for_auction := 0;
      IF old_counts THEN d_copies := -1; END IF;
      IF old_listing IS NOT NULL THEN
        d_listings_removed := 1; d_closed := 1;
        set_first_delist := true; set_last_delist := true;
        IF OLD."ListedAt" IS NOT NULL THEN
          d_duration_secs := EXTRACT(EPOCH FROM (ts_now - OLD."ListedAt"))::bigint;
          IF d_duration_secs < 0 THEN d_duration_secs := 0; END IF;
        END IF;
        IF old_listing = 'ForSale'    THEN d_for_sale    := -1;
        ELSIF old_listing = 'ForTrade'   THEN d_for_trade   := -1;
        ELSIF old_listing = 'ForAuction' THEN d_for_auction := -1;
        END IF;
      END IF;
      PERFORM inv_apply_useritem_delta(
        OLD."ItemId", OLD."ItemVersionId",
        d_copies, d_for_sale, d_for_trade, d_for_auction,
        0, d_listings_removed, d_closed, d_duration_secs,
        ts_now, false, false, set_first_delist, set_last_delist
      );

      d_copies := 0; d_for_sale := 0; d_for_trade := 0; d_for_auction := 0;
      d_listings_removed := 0; d_closed := 0; d_duration_secs := 0;
      set_first_delist := false; set_last_delist := false;
      new_counts  := NEW."Status" NOT IN ('Pending','Inactive');
      new_listing := CASE WHEN NEW."Status" IN ('ForSale','ForTrade','ForAuction') THEN NEW."Status"::text ELSE NULL END;
      IF new_counts THEN d_copies := 1; END IF;
      IF new_listing IS NOT NULL THEN
        d_listings_created := 1; set_first_listing := true; set_last_listing := true;
        IF new_listing = 'ForSale'    THEN d_for_sale    := 1;
        ELSIF new_listing = 'ForTrade'   THEN d_for_trade   := 1;
        ELSIF new_listing = 'ForAuction' THEN d_for_auction := 1;
        END IF;
      END IF;
      PERFORM inv_apply_useritem_delta(
        NEW."ItemId", NEW."ItemVersionId",
        d_copies, d_for_sale, d_for_trade, d_for_auction,
        d_listings_created, 0, 0, 0,
        ts_now, set_first_listing, set_last_listing, false, false
      );
      RETURN NEW;
    END IF;

    -- Same target, status may have changed.
    IF OLD."Status" = NEW."Status" THEN RETURN NEW; END IF;

    old_counts  := OLD."Status" NOT IN ('Pending','Inactive');
    new_counts  := NEW."Status" NOT IN ('Pending','Inactive');
    old_listing := CASE WHEN OLD."Status" IN ('ForSale','ForTrade','ForAuction') THEN OLD."Status"::text ELSE NULL END;
    new_listing := CASE WHEN NEW."Status" IN ('ForSale','ForTrade','ForAuction') THEN NEW."Status"::text ELSE NULL END;

    d_copies := (CASE WHEN new_counts THEN 1 ELSE 0 END) - (CASE WHEN old_counts THEN 1 ELSE 0 END);

    IF old_listing = 'ForSale'    THEN d_for_sale    := d_for_sale    - 1; END IF;
    IF old_listing = 'ForTrade'   THEN d_for_trade   := d_for_trade   - 1; END IF;
    IF old_listing = 'ForAuction' THEN d_for_auction := d_for_auction - 1; END IF;
    IF new_listing = 'ForSale'    THEN d_for_sale    := d_for_sale    + 1; END IF;
    IF new_listing = 'ForTrade'   THEN d_for_trade   := d_for_trade   + 1; END IF;
    IF new_listing = 'ForAuction' THEN d_for_auction := d_for_auction + 1; END IF;

    IF old_listing IS NULL AND new_listing IS NOT NULL THEN
      d_listings_created := 1; set_first_listing := true; set_last_listing := true;
    ELSIF old_listing IS NOT NULL AND new_listing IS NULL THEN
      d_listings_removed := 1; d_closed := 1;
      set_first_delist := true; set_last_delist := true;
      IF OLD."ListedAt" IS NOT NULL THEN
        d_duration_secs := EXTRACT(EPOCH FROM (ts_now - OLD."ListedAt"))::bigint;
        IF d_duration_secs < 0 THEN d_duration_secs := 0; END IF;
      END IF;
    ELSIF old_listing IS NOT NULL AND new_listing IS NOT NULL AND old_listing <> new_listing THEN
      d_listings_removed := 1; d_listings_created := 1; set_last_listing := true;
    END IF;

    PERFORM inv_apply_useritem_delta(
      NEW."ItemId", NEW."ItemVersionId",
      d_copies, d_for_sale, d_for_trade, d_for_auction,
      d_listings_created, d_listings_removed, d_closed, d_duration_secs,
      ts_now, set_first_listing, set_last_listing, set_first_delist, set_last_delist
    );
    RETURN NEW;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_useritem_counters ON "UserItem";
CREATE TRIGGER trg_useritem_counters
AFTER INSERT OR UPDATE OF "Status","ItemId","ItemVersionId" OR DELETE
ON "UserItem"
FOR EACH ROW EXECUTE FUNCTION inv_useritem_counters();

-- 8.3 Trigger function: Wishlist AFTER INSERT/UPDATE/DELETE -------------------
CREATE OR REPLACE FUNCTION inv_wishlist_counters() RETURNS TRIGGER AS $fn$
DECLARE
  d_wish  INT := 0;
  d_track INT := 0;
  target_type TEXT;
  target_id   TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    target_type := NEW."TargetType"::text;
    target_id   := NEW."TargetId";
    d_wish  := 1;
    d_track := CASE WHEN NEW."TrackerEnabled" THEN 1 ELSE 0 END;
  ELSIF TG_OP = 'DELETE' THEN
    target_type := OLD."TargetType"::text;
    target_id   := OLD."TargetId";
    d_wish  := -1;
    d_track := CASE WHEN OLD."TrackerEnabled" THEN -1 ELSE 0 END;
  ELSE -- UPDATE
    IF (OLD."TargetType", OLD."TargetId") IS DISTINCT FROM (NEW."TargetType", NEW."TargetId") THEN
      IF OLD."TargetType"::text = 'ITEM_VERSION' THEN
        UPDATE "ItemVersion" SET "wishlistCount"="wishlistCount"-1,
          "advisorTrackedCount"="advisorTrackedCount"- CASE WHEN OLD."TrackerEnabled" THEN 1 ELSE 0 END
          WHERE id = OLD."TargetId";
      ELSIF OLD."TargetType"::text = 'ITEM' THEN
        UPDATE "Item" SET "wishlistCount"="wishlistCount"-1,
          "advisorTrackedCount"="advisorTrackedCount"- CASE WHEN OLD."TrackerEnabled" THEN 1 ELSE 0 END
          WHERE id = OLD."TargetId";
      ELSIF OLD."TargetType"::text = 'COLLECTION' THEN
        UPDATE "Collection" SET "wishlistCount"="wishlistCount"-1,
          "advisorTrackedCount"="advisorTrackedCount"- CASE WHEN OLD."TrackerEnabled" THEN 1 ELSE 0 END
          WHERE id = OLD."TargetId";
      END IF;
      target_type := NEW."TargetType"::text;
      target_id   := NEW."TargetId";
      d_wish  := 1;
      d_track := CASE WHEN NEW."TrackerEnabled" THEN 1 ELSE 0 END;
    ELSE
      IF OLD."TrackerEnabled" = NEW."TrackerEnabled" THEN RETURN NEW; END IF;
      target_type := NEW."TargetType"::text;
      target_id   := NEW."TargetId";
      d_wish  := 0;
      d_track := CASE WHEN NEW."TrackerEnabled" THEN 1 ELSE -1 END;
    END IF;
  END IF;

  IF target_type = 'ITEM_VERSION' THEN
    UPDATE "ItemVersion" SET
      "wishlistCount"        = "wishlistCount"        + d_wish,
      "advisorTrackedCount"  = "advisorTrackedCount"  + d_track
    WHERE id = target_id;
  ELSIF target_type = 'ITEM' THEN
    UPDATE "Item" SET
      "wishlistCount"        = "wishlistCount"        + d_wish,
      "advisorTrackedCount"  = "advisorTrackedCount"  + d_track
    WHERE id = target_id;
  ELSIF target_type = 'COLLECTION' THEN
    UPDATE "Collection" SET
      "wishlistCount"        = "wishlistCount"        + d_wish,
      "advisorTrackedCount"  = "advisorTrackedCount"  + d_track
    WHERE id = target_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wishlist_counters ON "Wishlist";
CREATE TRIGGER trg_wishlist_counters
AFTER INSERT OR UPDATE OF "TargetType","TargetId","TrackerEnabled" OR DELETE
ON "Wishlist"
FOR EACH ROW EXECUTE FUNCTION inv_wishlist_counters();

-- ============================================================================
-- 9) Indices for market panel queries
-- ============================================================================
CREATE INDEX IF NOT EXISTS "idx_collection_listings_total"
  ON "Collection" (("listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount") DESC);
CREATE INDEX IF NOT EXISTS "idx_item_listings_total"
  ON "Item" (("listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount") DESC);
CREATE INDEX IF NOT EXISTS "idx_itemversion_listings_total"
  ON "ItemVersion" (("listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount") DESC);

CREATE INDEX IF NOT EXISTS "idx_collection_wishlist"  ON "Collection"  ("wishlistCount" DESC);
CREATE INDEX IF NOT EXISTS "idx_item_wishlist"        ON "Item"        ("wishlistCount" DESC);
CREATE INDEX IF NOT EXISTS "idx_itemversion_wishlist" ON "ItemVersion" ("wishlistCount" DESC);
