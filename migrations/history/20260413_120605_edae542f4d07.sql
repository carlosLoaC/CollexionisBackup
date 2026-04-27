-- Data-rigorous metrics foundation for rarity + market + token pricing.
-- Ejecuta: pnpm migration

-- --------------------------------------------------------------------------
-- 1) Daily snapshots for statistical rarity hierarchy
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "TagRarityDailySnapshot" (
	"id"            UUID        NOT NULL DEFAULT gen_random_uuid(),
	"tagId"         TEXT        NOT NULL,
	"snapshotDate"  DATE        NOT NULL,
	"totalCopies"   INT         NOT NULL DEFAULT 0,
	"uniqueOwners"  INT         NOT NULL DEFAULT 0,
	"rarityScore"   DECIMAL(12,8),
	"rarity"        TEXT,
	"createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "TagRarityDailySnapshot_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "TagRarityDailySnapshot_tagId_snapshotDate_key" UNIQUE ("tagId", "snapshotDate")
);

CREATE INDEX IF NOT EXISTS "idx_tag_rarity_snapshot_date"
	ON "TagRarityDailySnapshot" ("snapshotDate" DESC);

CREATE INDEX IF NOT EXISTS "idx_tag_rarity_snapshot_tag_date"
	ON "TagRarityDailySnapshot" ("tagId", "snapshotDate" DESC);

CREATE TABLE IF NOT EXISTS "CollectionRarityDailySnapshot" (
	"id"            UUID        NOT NULL DEFAULT gen_random_uuid(),
	"collectionId"  TEXT        NOT NULL,
	"tagId"         TEXT,
	"snapshotDate"  DATE        NOT NULL,
	"totalCopies"   INT         NOT NULL DEFAULT 0,
	"uniqueOwners"  INT         NOT NULL DEFAULT 0,
	"rarityScore"   DECIMAL(12,8),
	"rarity"        TEXT,
	"createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "CollectionRarityDailySnapshot_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "CollectionRarityDailySnapshot_collectionId_snapshotDate_key" UNIQUE ("collectionId", "snapshotDate")
);

CREATE INDEX IF NOT EXISTS "idx_collection_rarity_snapshot_date"
	ON "CollectionRarityDailySnapshot" ("snapshotDate" DESC);

CREATE INDEX IF NOT EXISTS "idx_collection_rarity_snapshot_collection_date"
	ON "CollectionRarityDailySnapshot" ("collectionId", "snapshotDate" DESC);

CREATE TABLE IF NOT EXISTS "ItemRarityDailySnapshot" (
	"id"            UUID        NOT NULL DEFAULT gen_random_uuid(),
	"itemId"        TEXT        NOT NULL,
	"collectionId"  TEXT,
	"snapshotDate"  DATE        NOT NULL,
	"totalCopies"   INT         NOT NULL DEFAULT 0,
	"uniqueOwners"  INT         NOT NULL DEFAULT 0,
	"rarityScore"   DECIMAL(12,8),
	"rarity"        TEXT,
	"createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "ItemRarityDailySnapshot_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "ItemRarityDailySnapshot_itemId_snapshotDate_key" UNIQUE ("itemId", "snapshotDate")
);

CREATE INDEX IF NOT EXISTS "idx_item_rarity_snapshot_date"
	ON "ItemRarityDailySnapshot" ("snapshotDate" DESC);

CREATE INDEX IF NOT EXISTS "idx_item_rarity_snapshot_item_date"
	ON "ItemRarityDailySnapshot" ("itemId", "snapshotDate" DESC);

-- --------------------------------------------------------------------------
-- 2) Market state + audit events (source of truth for availability/periodicity)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "MarketAssetState" (
	"id"                    UUID        NOT NULL DEFAULT gen_random_uuid(),
	"assetType"             TEXT        NOT NULL,
	"assetRecordId"         TEXT        NOT NULL,
	"activeListingsCount"   INT         NOT NULL DEFAULT 0,
	"lastMarketAt"          TIMESTAMPTZ,
	"lastListedAt"          TIMESTAMPTZ,
	"lastUnlistedAt"        TIMESTAMPTZ,
	"lastSoldAt"            TIMESTAMPTZ,
	"rolling7dNewListings"  INT         NOT NULL DEFAULT 0,
	"rolling30dNewListings" INT         NOT NULL DEFAULT 0,
	"createdAt"             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	"updatedAt"             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "MarketAssetState_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "MarketAssetState_assetType_assetRecordId_key" UNIQUE ("assetType", "assetRecordId")
);

CREATE INDEX IF NOT EXISTS "idx_marketassetstate_asset"
	ON "MarketAssetState" ("assetType", "assetRecordId");

CREATE INDEX IF NOT EXISTS "idx_marketassetstate_lastmarketat"
	ON "MarketAssetState" ("lastMarketAt" DESC);

CREATE INDEX IF NOT EXISTS "idx_marketassetstate_activecount"
	ON "MarketAssetState" ("activeListingsCount" DESC);

CREATE TABLE IF NOT EXISTS "MarketListingEvent" (
	"id"             UUID        NOT NULL DEFAULT gen_random_uuid(),
	"listingId"      TEXT,
	"assetType"      TEXT        NOT NULL,
	"assetRecordId"  TEXT        NOT NULL,
	"ownerId"        TEXT,
	"eventType"      TEXT        NOT NULL,
	"previousStatus" TEXT,
	"newStatus"      TEXT,
	"occurredAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	"metadata"       JSONB       NOT NULL DEFAULT '{}'::jsonb,
	CONSTRAINT "MarketListingEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_marketlistingevent_asset_time"
	ON "MarketListingEvent" ("assetType", "assetRecordId", "occurredAt" DESC);

CREATE INDEX IF NOT EXISTS "idx_marketlistingevent_type_time"
	ON "MarketListingEvent" ("eventType", "occurredAt" DESC);

CREATE INDEX IF NOT EXISTS "idx_marketlistingevent_listingid"
	ON "MarketListingEvent" ("listingId");

-- --------------------------------------------------------------------------
-- 3) Token pricing audit (economic rigor + explainability)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "TokenPricingAudit" (
	"id"                    TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
	"actorId"               TEXT        NOT NULL,
	"operationKind"         TEXT        NOT NULL,
	"assetType"             TEXT,
	"assetRecordId"         TEXT,
	"targetRarity"          TEXT,
	"rarityScore"           DECIMAL(12,8),
	"availabilityScore"     DECIMAL(12,8),
	"periodicityScore"      DECIMAL(12,8),
	"demandScore"           DECIMAL(12,8),
	"finalDifficultyScore"  DECIMAL(12,8),
	"tokenCost"             INT         NOT NULL,
	"formulaVersion"        TEXT        NOT NULL DEFAULT 'v0_beta',
	"inputs"                JSONB       NOT NULL DEFAULT '{}'::jsonb,
	"createdAt"             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "TokenPricingAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_tokenpricingaudit_actor_createdat"
	ON "TokenPricingAudit" ("actorId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "idx_tokenpricingaudit_operation_createdat"
	ON "TokenPricingAudit" ("operationKind", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "idx_tokenpricingaudit_asset_createdat"
	ON "TokenPricingAudit" ("assetType", "assetRecordId", "createdAt" DESC);

-- --------------------------------------------------------------------------
-- 4) Daily behavior metrics (beta calibration without PRO monetization)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "ActorDailyUsageMetric" (
	"id"                       TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
	"actorId"                  TEXT        NOT NULL,
	"metricDate"               DATE        NOT NULL,
	"appSessionSeconds"        INT         NOT NULL DEFAULT 0,
	"showcaseSeconds"          INT         NOT NULL DEFAULT 0,
	"manualSearchCount"        INT         NOT NULL DEFAULT 0,
	"listingInteractionCount"  INT         NOT NULL DEFAULT 0,
	"wishlistInteractionCount" INT         NOT NULL DEFAULT 0,
	"matchFoundCount"          INT         NOT NULL DEFAULT 0,
	"createdAt"                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	"updatedAt"                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "ActorDailyUsageMetric_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "ActorDailyUsageMetric_actorId_metricDate_key" UNIQUE ("actorId", "metricDate")
);

CREATE INDEX IF NOT EXISTS "idx_actordailyusagemetric_date"
	ON "ActorDailyUsageMetric" ("metricDate" DESC);

CREATE INDEX IF NOT EXISTS "idx_actordailyusagemetric_actor_date"
	ON "ActorDailyUsageMetric" ("actorId", "metricDate" DESC);

-- --------------------------------------------------------------------------
-- 5) Trigger helpers for TradingListing -> market state + event log
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._is_listing_active(p_status text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
	SELECT COALESCE(lower(trim(p_status)) IN ('active', 'listed', 'forsale', 'fortrade', 'forauction'), false);
$$;

CREATE OR REPLACE FUNCTION public._refresh_market_asset_state(
	p_asset_type text,
	p_asset_record_id text
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
	v_active_count   INT := 0;
	v_last_market_at TIMESTAMPTZ;
	v_last_listed_at TIMESTAMPTZ;
	v_last_sold_at   TIMESTAMPTZ;
	v_rolling_7d     INT := 0;
	v_rolling_30d    INT := 0;
BEGIN
	SELECT COUNT(*)::INT
		INTO v_active_count
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id
		AND public._is_listing_active("Status"::text);

	SELECT MAX("UpdatedAt")
		INTO v_last_market_at
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id;

	SELECT MAX("CreatedAt")
		INTO v_last_listed_at
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id;

	SELECT MAX("SoldAt")
		INTO v_last_sold_at
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id;

	SELECT COUNT(*)::INT
		INTO v_rolling_7d
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id
		AND "CreatedAt" >= NOW() - INTERVAL '7 days';

	SELECT COUNT(*)::INT
		INTO v_rolling_30d
	FROM "TradingListing"
	WHERE "AssetType"::text = p_asset_type
		AND "AssetRecordId" = p_asset_record_id
		AND "CreatedAt" >= NOW() - INTERVAL '30 days';

	INSERT INTO "MarketAssetState" (
		"assetType",
		"assetRecordId",
		"activeListingsCount",
		"lastMarketAt",
		"lastListedAt",
		"lastSoldAt",
		"rolling7dNewListings",
		"rolling30dNewListings",
		"updatedAt"
	)
	VALUES (
		p_asset_type,
		p_asset_record_id,
		v_active_count,
		v_last_market_at,
		v_last_listed_at,
		v_last_sold_at,
		v_rolling_7d,
		v_rolling_30d,
		NOW()
	)
	ON CONFLICT ("assetType", "assetRecordId")
	DO UPDATE SET
		"activeListingsCount"   = EXCLUDED."activeListingsCount",
		"lastMarketAt"          = EXCLUDED."lastMarketAt",
		"lastListedAt"          = EXCLUDED."lastListedAt",
		"lastSoldAt"            = EXCLUDED."lastSoldAt",
		"rolling7dNewListings"  = EXCLUDED."rolling7dNewListings",
		"rolling30dNewListings" = EXCLUDED."rolling30dNewListings",
		"updatedAt"             = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public._trg_tradinglisting_market_metrics()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	v_event_type text;
	v_old_active boolean;
	v_new_active boolean;
	v_prev_status text;
	v_new_status text;
BEGIN
	IF TG_OP = 'INSERT' THEN
		v_prev_status := NULL;
		v_new_status := NEW."Status"::text;
		v_new_active := public._is_listing_active(v_new_status);
		v_event_type := CASE WHEN v_new_active THEN 'LISTED' ELSE 'STATUS_CHANGED' END;

		INSERT INTO "MarketListingEvent" (
			"listingId", "assetType", "assetRecordId", "ownerId", "eventType", "newStatus", "metadata"
		) VALUES (
			NEW."Id"::text,
			NEW."AssetType"::text,
			NEW."AssetRecordId",
			NEW."OwnerId",
			v_event_type,
			v_new_status,
			jsonb_build_object('source', 'trigger', 'op', TG_OP)
		);

		PERFORM public._refresh_market_asset_state(NEW."AssetType"::text, NEW."AssetRecordId");
		RETURN NEW;
	END IF;

	IF TG_OP = 'UPDATE' THEN
		v_prev_status := OLD."Status"::text;
		v_new_status := NEW."Status"::text;
		v_old_active := public._is_listing_active(v_prev_status);
		v_new_active := public._is_listing_active(v_new_status);

		IF OLD."AssetType"::text <> NEW."AssetType"::text
			 OR OLD."AssetRecordId" <> NEW."AssetRecordId" THEN
			PERFORM public._refresh_market_asset_state(OLD."AssetType"::text, OLD."AssetRecordId");
			PERFORM public._refresh_market_asset_state(NEW."AssetType"::text, NEW."AssetRecordId");

			INSERT INTO "MarketListingEvent" (
				"listingId", "assetType", "assetRecordId", "ownerId", "eventType", "previousStatus", "newStatus", "metadata"
			) VALUES (
				NEW."Id"::text,
				NEW."AssetType"::text,
				NEW."AssetRecordId",
				NEW."OwnerId",
				'STATUS_CHANGED',
				v_prev_status,
				v_new_status,
				jsonb_build_object('source', 'trigger', 'op', TG_OP, 'assetRelocated', true)
			);

			RETURN NEW;
		END IF;

		IF v_old_active = false AND v_new_active = true THEN
			v_event_type := 'LISTED';
		ELSIF v_old_active = true AND v_new_active = false THEN
			v_event_type := CASE WHEN lower(COALESCE(v_new_status, '')) = 'sold' THEN 'SOLD' ELSE 'UNLISTED' END;
		ELSIF v_prev_status IS DISTINCT FROM v_new_status THEN
			v_event_type := 'STATUS_CHANGED';
		ELSE
			v_event_type := 'UPDATED';
		END IF;

		INSERT INTO "MarketListingEvent" (
			"listingId", "assetType", "assetRecordId", "ownerId", "eventType", "previousStatus", "newStatus", "metadata"
		) VALUES (
			NEW."Id"::text,
			NEW."AssetType"::text,
			NEW."AssetRecordId",
			NEW."OwnerId",
			v_event_type,
			v_prev_status,
			v_new_status,
			jsonb_build_object('source', 'trigger', 'op', TG_OP)
		);

		PERFORM public._refresh_market_asset_state(NEW."AssetType"::text, NEW."AssetRecordId");
		RETURN NEW;
	END IF;

	IF TG_OP = 'DELETE' THEN
		v_prev_status := OLD."Status"::text;
		v_old_active := public._is_listing_active(v_prev_status);
		v_event_type := CASE WHEN v_old_active THEN 'UNLISTED' ELSE 'DELETED' END;

		INSERT INTO "MarketListingEvent" (
			"listingId", "assetType", "assetRecordId", "ownerId", "eventType", "previousStatus", "metadata"
		) VALUES (
			OLD."Id"::text,
			OLD."AssetType"::text,
			OLD."AssetRecordId",
			OLD."OwnerId",
			v_event_type,
			v_prev_status,
			jsonb_build_object('source', 'trigger', 'op', TG_OP)
		);

		PERFORM public._refresh_market_asset_state(OLD."AssetType"::text, OLD."AssetRecordId");
		RETURN OLD;
	END IF;

	RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_tradinglisting_market_metrics ON "TradingListing";

CREATE TRIGGER trg_tradinglisting_market_metrics
AFTER INSERT OR UPDATE OR DELETE ON "TradingListing"
FOR EACH ROW EXECUTE FUNCTION public._trg_tradinglisting_market_metrics();

-- --------------------------------------------------------------------------
-- 6) Backfill current listing-derived market state in one pass
-- --------------------------------------------------------------------------

INSERT INTO "MarketAssetState" (
	"assetType",
	"assetRecordId",
	"activeListingsCount",
	"lastMarketAt",
	"lastListedAt",
	"lastSoldAt",
	"rolling7dNewListings",
	"rolling30dNewListings",
	"createdAt",
	"updatedAt"
)
SELECT
	t."AssetType"::text AS "assetType",
	t."AssetRecordId"   AS "assetRecordId",
	COUNT(*) FILTER (WHERE public._is_listing_active(t."Status"::text))::INT AS "activeListingsCount",
	MAX(t."UpdatedAt") AS "lastMarketAt",
	MAX(t."CreatedAt") AS "lastListedAt",
	MAX(t."SoldAt")    AS "lastSoldAt",
	COUNT(*) FILTER (WHERE t."CreatedAt" >= NOW() - INTERVAL '7 days')::INT AS "rolling7dNewListings",
	COUNT(*) FILTER (WHERE t."CreatedAt" >= NOW() - INTERVAL '30 days')::INT AS "rolling30dNewListings",
	NOW(),
	NOW()
FROM "TradingListing" t
GROUP BY t."AssetType", t."AssetRecordId"
ON CONFLICT ("assetType", "assetRecordId")
DO UPDATE SET
	"activeListingsCount"   = EXCLUDED."activeListingsCount",
	"lastMarketAt"          = EXCLUDED."lastMarketAt",
	"lastListedAt"          = EXCLUDED."lastListedAt",
	"lastSoldAt"            = EXCLUDED."lastSoldAt",
	"rolling7dNewListings"  = EXCLUDED."rolling7dNewListings",
	"rolling30dNewListings" = EXCLUDED."rolling30dNewListings",
	"updatedAt"             = NOW();

-- --------------------------------------------------------------------------
-- 7) Seed formula settings for pricing calibration
-- --------------------------------------------------------------------------

INSERT INTO "SystemSetting" ("id", "key", "value", "description", "category") VALUES
	(gen_random_uuid()::text, 'pricing.tokens.formula.version', 'v0_beta', 'Versión activa de fórmula de costo en tokens', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.advisor.min', '1', 'Costo mínimo Advisor', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.advisor.max', '40', 'Costo máximo Advisor', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.agent.min', '3', 'Costo mínimo Agent', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.agent.max', '120', 'Costo máximo Agent', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.weight.rarity', '0.35', 'Peso del factor rareza en dificultad', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.weight.availability', '0.30', 'Peso del factor disponibilidad en dificultad', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.weight.periodicity', '0.20', 'Peso del factor periodicidad en dificultad', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.weight.demand', '0.15', 'Peso del factor demanda en dificultad', 'pricing'),
	(gen_random_uuid()::text, 'pricing.tokens.gamma', '1.30', 'Curvatura de la dificultad para mapear a costo token', 'pricing')
ON CONFLICT ("key") DO NOTHING;

ANALYZE "TagRarityDailySnapshot";
ANALYZE "CollectionRarityDailySnapshot";
ANALYZE "ItemRarityDailySnapshot";
ANALYZE "MarketAssetState";
ANALYZE "MarketListingEvent";
ANALYZE "TokenPricingAudit";
ANALYZE "ActorDailyUsageMetric";
