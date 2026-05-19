-- ============================================================================
-- Phase A — FIX: Collection counters must reflect UserCollection (not rolled-up UserItem)
-- 2026-05-06
--
-- Conceptual rule: each catalog level counts copies of its OWN template.
--   Collection.totalCopiesReported  = COUNT(UserCollection)
--   Item.totalCopiesReported        = COUNT(UserItem)             [unchanged]
--   ItemVersion.totalCopiesReported = COUNT(UserItem WHERE IVId)  [unchanged]
--
-- Same for listingsForX / firstListingAt / lastListingAt / closed / duration:
--   Collection counters must come from UserCollection, not aggregated UserItem.
--
-- Wishlist counters are correct (Wishlist is polymorphic by TargetType).
-- ============================================================================

-- 1) Reset Collection.* counters that were wrongly aggregated from UserItem ---
UPDATE "Collection" SET
  "totalCopiesReported"         = 0,
  "listingsForSaleCount"        = 0,
  "listingsForTradeCount"       = 0,
  "listingsForAuctionCount"     = 0,
  "totalListingDurationSeconds" = 0,
  "closedListingsCount"         = 0,
  "listingsCreatedCount"        = 0,
  "listingsRemovedCount"        = 0,
  "firstListingAt"              = NULL,
  "lastListingAt"               = NULL,
  "firstDelistAt"               = NULL,
  "lastDelistAt"                = NULL;

-- 2) Backfill Collection.totalCopiesReported from UserCollection -------------
WITH agg AS (
  SELECT "CollectionId" AS id, COUNT(*)::int AS n
  FROM "UserCollection"
  WHERE "Status" NOT IN ('Pending','Inactive')
  GROUP BY "CollectionId"
)
UPDATE "Collection" c SET "totalCopiesReported" = agg.n FROM agg WHERE c.id = agg.id;

-- 3) Backfill Collection.listingsForXCount from UserCollection ---------------
WITH agg AS (
  SELECT "CollectionId" AS id,
    SUM(CASE WHEN "Status"='ForSale'    THEN 1 ELSE 0 END)::int AS s,
    SUM(CASE WHEN "Status"='ForTrade'   THEN 1 ELSE 0 END)::int AS t,
    SUM(CASE WHEN "Status"='ForAuction' THEN 1 ELSE 0 END)::int AS a
  FROM "UserCollection"
  WHERE "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "CollectionId"
)
UPDATE "Collection" c
SET "listingsForSaleCount"=agg.s, "listingsForTradeCount"=agg.t, "listingsForAuctionCount"=agg.a
FROM agg WHERE c.id = agg.id;

-- 4) Backfill firstListingAt / lastListingAt for currently-listed UserCollections --
WITH agg AS (
  SELECT "CollectionId" AS id,
    MIN(COALESCE("ListedAt","UpdatedAt")) AS first_at,
    MAX(COALESCE("ListedAt","UpdatedAt")) AS last_at
  FROM "UserCollection"
  WHERE "Status" IN ('ForSale','ForTrade','ForAuction')
  GROUP BY "CollectionId"
)
UPDATE "Collection" c
SET "firstListingAt"=agg.first_at, "lastListingAt"=agg.last_at
FROM agg WHERE c.id = agg.id;

UPDATE "Collection"
  SET "listingsCreatedCount" = "listingsForSaleCount" + "listingsForTradeCount" + "listingsForAuctionCount";

-- 5) Replace UserItem trigger helper: only touch Item + ItemVersion ----------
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
  WHERE id = p_item_id;
END;
$fn$ LANGUAGE plpgsql;

-- 6) Helper for UserCollection deltas (touches Collection only) --------------
CREATE OR REPLACE FUNCTION inv_apply_usercollection_delta(
  p_collection_id    TEXT,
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
BEGIN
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
  WHERE id = p_collection_id;
END;
$fn$ LANGUAGE plpgsql;

-- 7) Trigger function for UserCollection -------------------------------------
CREATE OR REPLACE FUNCTION inv_usercollection_counters() RETURNS TRIGGER AS $fn$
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
    PERFORM inv_apply_usercollection_delta(
      NEW."CollectionId",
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
    PERFORM inv_apply_usercollection_delta(
      OLD."CollectionId",
      d_copies, d_for_sale, d_for_trade, d_for_auction,
      d_listings_created, d_listings_removed, d_closed, d_duration_secs,
      ts_now, set_first_listing, set_last_listing, set_first_delist, set_last_delist
    );
    RETURN OLD;

  ELSE -- UPDATE
    IF OLD."CollectionId" IS DISTINCT FROM NEW."CollectionId" THEN
      old_counts  := OLD."Status" NOT IN ('Pending','Inactive');
      old_listing := CASE WHEN OLD."Status" IN ('ForSale','ForTrade','ForAuction') THEN OLD."Status"::text ELSE NULL END;
      IF old_counts THEN d_copies := -1; END IF;
      IF old_listing IS NOT NULL THEN
        d_listings_removed := 1; d_closed := 1; set_first_delist := true; set_last_delist := true;
        IF OLD."ListedAt" IS NOT NULL THEN
          d_duration_secs := EXTRACT(EPOCH FROM (ts_now - OLD."ListedAt"))::bigint;
          IF d_duration_secs < 0 THEN d_duration_secs := 0; END IF;
        END IF;
        IF old_listing = 'ForSale'    THEN d_for_sale    := -1;
        ELSIF old_listing = 'ForTrade'   THEN d_for_trade   := -1;
        ELSIF old_listing = 'ForAuction' THEN d_for_auction := -1;
        END IF;
      END IF;
      PERFORM inv_apply_usercollection_delta(
        OLD."CollectionId",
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
      PERFORM inv_apply_usercollection_delta(
        NEW."CollectionId",
        d_copies, d_for_sale, d_for_trade, d_for_auction,
        d_listings_created, 0, 0, 0,
        ts_now, set_first_listing, set_last_listing, false, false
      );
      RETURN NEW;
    END IF;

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
      d_listings_removed := 1; d_closed := 1; set_first_delist := true; set_last_delist := true;
      IF OLD."ListedAt" IS NOT NULL THEN
        d_duration_secs := EXTRACT(EPOCH FROM (ts_now - OLD."ListedAt"))::bigint;
        IF d_duration_secs < 0 THEN d_duration_secs := 0; END IF;
      END IF;
    ELSIF old_listing IS NOT NULL AND new_listing IS NOT NULL AND old_listing <> new_listing THEN
      d_listings_removed := 1; d_listings_created := 1; set_last_listing := true;
    END IF;

    PERFORM inv_apply_usercollection_delta(
      NEW."CollectionId",
      d_copies, d_for_sale, d_for_trade, d_for_auction,
      d_listings_created, d_listings_removed, d_closed, d_duration_secs,
      ts_now, set_first_listing, set_last_listing, set_first_delist, set_last_delist
    );
    RETURN NEW;
  END IF;
END;
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_usercollection_counters ON "UserCollection";
CREATE TRIGGER trg_usercollection_counters
AFTER INSERT OR UPDATE OF "Status","CollectionId" OR DELETE
ON "UserCollection"
FOR EACH ROW EXECUTE FUNCTION inv_usercollection_counters();
