-- ==========================================================================
-- Performance indexes + new columns
-- Idempotent: every statement uses IF NOT EXISTS / IF NOT EXISTS.
--
-- WHAT THIS FIXES:
--  1. Full-table scans on UserCollection/UserItem/UserItemVersion caused by
--     missing CollectionId / ItemId / ItemVersionId indexes (used in ALL
--     governance ownership queries).
--  2. ActorReputationEvent had ZERO indexes beyond the PK.
--  3. Notification inbox queries lacked the covering composite index.
--  4. TradingOffer / TradingTransaction missing user+status composites.
--  5. Wishlist automation job was doing full-table scans for TrackerEnabled.
--
-- NEW COLUMNS:
--  - Notification.expiresAt        — notification TTL; feeds cleanup job
--  - UserCollection/Item/Version.ListedAt — records when status went to
--    ForSale/ForTrade/ForAuction (separate from UpdatedAt edits)
--  - Actor.lastActiveAt            — last login/activity; feeds matching sort
--  - Wishlist.TrackerMatchCount    — cheap counter replaces aggregate query
-- ==========================================================================

-- --------------------------------------------------------------------------
-- NEW COLUMNS (all nullable / defaulted → zero-downtime deploy)
-- --------------------------------------------------------------------------

-- Notification expiry for cleanup job and mobile suppression
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMPTZ NULL;

-- When each inventory asset was first listed on the marketplace
ALTER TABLE "UserCollection"  ADD COLUMN IF NOT EXISTS "ListedAt" TIMESTAMPTZ NULL;
ALTER TABLE "UserItem"        ADD COLUMN IF NOT EXISTS "ListedAt" TIMESTAMPTZ NULL;
ALTER TABLE "UserItemVersion" ADD COLUMN IF NOT EXISTS "ListedAt" TIMESTAMPTZ NULL;

-- Last activity timestamp for Actor (feeds "recently active" sorting)
ALTER TABLE "Actor" ADD COLUMN IF NOT EXISTS "lastActiveAt" TIMESTAMPTZ NULL;

-- Running count of tracker matches for Wishlist (avoids COUNT aggregate)
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerMatchCount" INT NOT NULL DEFAULT 0;

-- --------------------------------------------------------------------------
-- UserCollection
-- --------------------------------------------------------------------------

-- CollectionId was NOT indexed — governance ownership queries were full scans
CREATE INDEX IF NOT EXISTS idx_usercollection_collectionid
  ON "UserCollection" ("CollectionId");

CREATE INDEX IF NOT EXISTS idx_usercollection_userid_status
  ON "UserCollection" ("UserId", "Status");

CREATE INDEX IF NOT EXISTS idx_usercollection_collectionid_status
  ON "UserCollection" ("CollectionId", "Status");

-- Marketplace recency sort
CREATE INDEX IF NOT EXISTS idx_usercollection_status_updatedat
  ON "UserCollection" ("Status", "UpdatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_usercollection_userid_updatedat
  ON "UserCollection" ("UserId", "UpdatedAt" DESC);

-- Partial: only rows that are actively listed
CREATE INDEX IF NOT EXISTS idx_usercollection_listedat
  ON "UserCollection" ("ListedAt" DESC) WHERE "ListedAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- UserItem
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_useritem_itemid
  ON "UserItem" ("ItemId");

CREATE INDEX IF NOT EXISTS idx_useritem_userid_status
  ON "UserItem" ("UserId", "Status");

CREATE INDEX IF NOT EXISTS idx_useritem_itemid_status
  ON "UserItem" ("ItemId", "Status");

CREATE INDEX IF NOT EXISTS idx_useritem_status_updatedat
  ON "UserItem" ("Status", "UpdatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_useritem_userid_updatedat
  ON "UserItem" ("UserId", "UpdatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_useritem_listedat
  ON "UserItem" ("ListedAt" DESC) WHERE "ListedAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- UserItemVersion
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_useritemversion_itemversionid
  ON "UserItemVersion" ("ItemVersionId");

CREATE INDEX IF NOT EXISTS idx_useritemversion_userid_status
  ON "UserItemVersion" ("UserId", "Status");

CREATE INDEX IF NOT EXISTS idx_useritemversion_itemversionid_status
  ON "UserItemVersion" ("ItemVersionId", "Status");

CREATE INDEX IF NOT EXISTS idx_useritemversion_status_updatedat
  ON "UserItemVersion" ("Status", "UpdatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_useritemversion_userid_updatedat
  ON "UserItemVersion" ("UserId", "UpdatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_useritemversion_listedat
  ON "UserItemVersion" ("ListedAt" DESC) WHERE "ListedAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- Notification — covering composite for paginated inbox
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_notification_recipientid_status
  ON "Notification" ("recipientId", "status");

CREATE INDEX IF NOT EXISTS idx_notification_recipientid_status_createdat
  ON "Notification" ("recipientId", "status", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS idx_notification_recipientid_createdat
  ON "Notification" ("recipientId", "createdAt" DESC);

-- Partial index for cleanup job: only rows with expiry set
CREATE INDEX IF NOT EXISTS idx_notification_expiresat
  ON "Notification" ("expiresAt") WHERE "expiresAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- Actor — status + role for filtering + lastActiveAt
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_actor_status
  ON "Actor" ("status");

-- Note: rol column (mapped from role field)
CREATE INDEX IF NOT EXISTS idx_actor_rol
  ON "Actor" ("rol");

CREATE INDEX IF NOT EXISTS idx_actor_status_rol
  ON "Actor" ("status", "rol");

CREATE INDEX IF NOT EXISTS idx_actor_lastactiveat
  ON "Actor" ("lastActiveAt" DESC) WHERE "lastActiveAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- ActorReputationEvent — ZERO indexes on this table besides PK
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_actorreputationevent_actorid
  ON "ActorReputationEvent" ("actorId");

CREATE INDEX IF NOT EXISTS idx_actorreputationevent_actorid_createdat
  ON "ActorReputationEvent" ("actorId", "createdAt" DESC);

-- --------------------------------------------------------------------------
-- TradingOffer — offers by participant + status
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_tradingoffer_fromuserid_status
  ON "TradingOffer" ("FromUserId", "Status");

CREATE INDEX IF NOT EXISTS idx_tradingoffer_touserid_status
  ON "TradingOffer" ("ToUserId", "Status");

CREATE INDEX IF NOT EXISTS idx_tradingoffer_createdat
  ON "TradingOffer" ("CreatedAt" DESC);

-- --------------------------------------------------------------------------
-- TradingTransaction — active transactions per participant
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_tradingtransaction_initiatoruserid_status
  ON "TradingTransaction" ("InitiatorUserId", "Status");

CREATE INDEX IF NOT EXISTS idx_tradingtransaction_counterpartyuserid_status
  ON "TradingTransaction" ("CounterpartyUserId", "Status");

-- Partial: only completed rows (analytics, archival)
CREATE INDEX IF NOT EXISTS idx_tradingtransaction_completedat
  ON "TradingTransaction" ("CompletedAt" DESC) WHERE "CompletedAt" IS NOT NULL;

-- --------------------------------------------------------------------------
-- Wishlist — tracker automation job + type filter
-- --------------------------------------------------------------------------

-- Automation job polls ONLY enabled trackers — full scan without this index
CREATE INDEX IF NOT EXISTS idx_wishlist_trackerenabled_trackerlastrunat
  ON "Wishlist" ("TrackerLastRunAt") WHERE "TrackerEnabled" = true;

CREATE INDEX IF NOT EXISTS idx_wishlist_actorid_targettype
  ON "Wishlist" ("ActorId", "TargetType");

-- --------------------------------------------------------------------------
-- Friendship — active + pending by participant
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_friendship_fromuserid_status
  ON "Friendship" ("FromUserId", "Status");

CREATE INDEX IF NOT EXISTS idx_friendship_touserid_status
  ON "Friendship" ("ToUserId", "Status");

-- --------------------------------------------------------------------------
-- Review — reputation aggregation
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_review_touserid_createdat
  ON "Review" ("ToUserId", "CreatedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_review_touserid_rating
  ON "Review" ("ToUserId", "Rating");

-- --------------------------------------------------------------------------
-- SuggestionVote — count approve / reject per suggestion
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_suggestionvote_suggestionid_votetype
  ON "SuggestionVote" ("suggestionId", "voteType");

-- --------------------------------------------------------------------------
-- Post — clan feed (sorted)
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_post_clanid_createdat
  ON "Post" ("clanId", "createdAt" DESC);

-- --------------------------------------------------------------------------
-- Clan — public discovery feed
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_clan_ispublic_createdat
  ON "Clan" ("isPublic", "createdAt" DESC);

-- --------------------------------------------------------------------------
-- AuditLog — entity-scoped lookup
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_auditlog_entity_entityid
  ON "AuditLog" ("entity", "entityId");

-- --------------------------------------------------------------------------
-- GovernanceAuditLog — suggestion timeline
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_governanceauditlog_suggestionid_timestamp
  ON "GovernanceAuditLog" ("suggestionId", "timestamp" DESC);

-- --------------------------------------------------------------------------
-- TradingTransactionGuideThread — open threads dashboard
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_tradingtransactionguidethread_status_createdat
  ON "TradingTransactionGuideThread" ("Status", "CreatedAt" DESC);

-- --------------------------------------------------------------------------
-- ANALYZE: update planner statistics for all modified tables
-- --------------------------------------------------------------------------

ANALYZE "UserCollection";
ANALYZE "UserItem";
ANALYZE "UserItemVersion";
ANALYZE "Notification";
ANALYZE "Actor";
ANALYZE "ActorReputationEvent";
ANALYZE "TradingOffer";
ANALYZE "TradingTransaction";
ANALYZE "Wishlist";
ANALYZE "Friendship";
ANALYZE "Review";
ANALYZE "SuggestionVote";
ANALYZE "Post";
ANALYZE "Clan";
ANALYZE "AuditLog";
ANALYZE "GovernanceAuditLog";
ANALYZE "TradingTransactionGuideThread";

DO $$
DECLARE
	enum_schema text;
	enum_type text;
BEGIN
	SELECT n.nspname, t.typname
	INTO enum_schema, enum_type
	FROM pg_type t
	JOIN pg_namespace n ON n.oid = t.typnamespace
	WHERE t.typname = 'NotificationType'
	LIMIT 1;

	IF enum_schema IS NULL OR enum_type IS NULL THEN
		CREATE TYPE "NotificationType" AS ENUM (
			'SUGGESTION_CREATED',
			'VOTE_RECEIVED',
			'SUGGESTION_CLOSED',
			'SUGGESTION_APPROVED',
			'SUGGESTION_REJECTED',
			'CHANGE_APPLIED',
			'PUBLISHER_REVIEW_REQUESTED',
			'SUGGESTION_MOVED_TO_COMMUNITY',
			'SUGGESTION_ESCALATED_SYSTEM',
			'SUGGESTION_ESCALATED_EXPERT',
			'OFFER_RECEIVED',
			'OFFER_ACCEPTED',
			'OFFER_REJECTED',
			'TRANSACTION_PENDING_CONFIRMATION',
			'TRANSACTION_COMPLETED',
			'TRANSACTION_CANCELLED',
			'TRANSACTION_DISPUTED_OPENED',
			'TRANSACTION_GUIDE_UPDATED',
			'TRACKER_MATCH_FOUND',
			'TRACKER_AUTO_ACTION_EXECUTED'
		);
		RETURN;
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'OFFER_RECEIVED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''OFFER_RECEIVED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'OFFER_ACCEPTED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''OFFER_ACCEPTED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'OFFER_REJECTED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''OFFER_REJECTED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRANSACTION_PENDING_CONFIRMATION'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRANSACTION_PENDING_CONFIRMATION''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRANSACTION_COMPLETED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRANSACTION_COMPLETED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRANSACTION_CANCELLED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRANSACTION_CANCELLED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRANSACTION_DISPUTED_OPENED'
	) THEN
			EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRANSACTION_DISPUTED_OPENED''', enum_schema, enum_type);
	END IF;
END$$;

-- ================================================
-- OWNERSHIP STATUS ALIGNMENT (Pending/New + remove InWishlist)
-- ================================================
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OwnershipStatus')
		 AND NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OwnershipStatus_new') THEN
		CREATE TYPE "OwnershipStatus_new" AS ENUM (
			'Pending',
			'New',
			'Active',
			'ForSale',
			'ForTrade',
			'ForAuction',
			'Trading',
			'Inactive'
		);
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'UserCollection' AND column_name = 'Status') THEN
		EXECUTE 'UPDATE "UserCollection" SET "Status" = ''Inactive'' WHERE "Status"::text = ''InWishlist''';
		EXECUTE 'ALTER TABLE "UserCollection" ALTER COLUMN "Status" DROP DEFAULT';
		EXECUTE 'ALTER TABLE "UserCollection" ALTER COLUMN "Status" TYPE "OwnershipStatus_new" USING "Status"::text::"OwnershipStatus_new"';
		EXECUTE 'ALTER TABLE "UserCollection" ALTER COLUMN "Status" SET DEFAULT ''Active''::"OwnershipStatus_new"';
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'UserItem' AND column_name = 'Status') THEN
		EXECUTE 'UPDATE "UserItem" SET "Status" = ''Inactive'' WHERE "Status"::text = ''InWishlist''';
		EXECUTE 'ALTER TABLE "UserItem" ALTER COLUMN "Status" DROP DEFAULT';
		EXECUTE 'ALTER TABLE "UserItem" ALTER COLUMN "Status" TYPE "OwnershipStatus_new" USING "Status"::text::"OwnershipStatus_new"';
		EXECUTE 'ALTER TABLE "UserItem" ALTER COLUMN "Status" SET DEFAULT ''Active''::"OwnershipStatus_new"';
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'UserItemVersion' AND column_name = 'Status') THEN
		EXECUTE 'UPDATE "UserItemVersion" SET "Status" = ''Inactive'' WHERE "Status"::text = ''InWishlist''';
		EXECUTE 'ALTER TABLE "UserItemVersion" ALTER COLUMN "Status" DROP DEFAULT';
		EXECUTE 'ALTER TABLE "UserItemVersion" ALTER COLUMN "Status" TYPE "OwnershipStatus_new" USING "Status"::text::"OwnershipStatus_new"';
		EXECUTE 'ALTER TABLE "UserItemVersion" ALTER COLUMN "Status" SET DEFAULT ''Active''::"OwnershipStatus_new"';
	END IF;

	IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'TradingTransfer' AND column_name = 'PreviousStatus') THEN
		EXECUTE 'UPDATE "TradingTransfer" SET "PreviousStatus" = ''Inactive'' WHERE "PreviousStatus"::text = ''InWishlist''';
		EXECUTE 'ALTER TABLE "TradingTransfer" ALTER COLUMN "PreviousStatus" TYPE "OwnershipStatus_new" USING "PreviousStatus"::text::"OwnershipStatus_new"';
	END IF;

	IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OwnershipStatus_new') THEN
		DROP TYPE IF EXISTS "OwnershipStatus";
		ALTER TYPE "OwnershipStatus_new" RENAME TO "OwnershipStatus";
	END IF;
END$$;

-- ================================================
-- NEW ENUMS FOR TRACKER/GUIDED MESSAGING
-- ================================================
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WishlistTargetType') THEN
		CREATE TYPE "WishlistTargetType" AS ENUM ('COLLECTION', 'ITEM', 'ITEM_VERSION');
	ELSE
		IF NOT EXISTS (
			SELECT 1
			FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTargetType' AND e.enumlabel = 'COLLECTION'
		) THEN
			ALTER TYPE "WishlistTargetType" ADD VALUE 'COLLECTION';
		END IF;

		IF NOT EXISTS (
			SELECT 1
			FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTargetType' AND e.enumlabel = 'ITEM'
		) THEN
			ALTER TYPE "WishlistTargetType" ADD VALUE 'ITEM';
		END IF;

		IF NOT EXISTS (
			SELECT 1
			FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTargetType' AND e.enumlabel = 'ITEM_VERSION'
		) THEN
			ALTER TYPE "WishlistTargetType" ADD VALUE 'ITEM_VERSION';
		END IF;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WishlistTrackerInventoryScope') THEN
		CREATE TYPE "WishlistTrackerInventoryScope" AS ENUM ('COPIES', 'SHOWCASE', 'COPIES_AND_SHOWCASE');
	ELSE
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTrackerInventoryScope' AND e.enumlabel = 'COPIES'
		) THEN
			ALTER TYPE "WishlistTrackerInventoryScope" ADD VALUE 'COPIES';
		END IF;

		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTrackerInventoryScope' AND e.enumlabel = 'SHOWCASE'
		) THEN
			ALTER TYPE "WishlistTrackerInventoryScope" ADD VALUE 'SHOWCASE';
		END IF;

		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTrackerInventoryScope' AND e.enumlabel = 'COPIES_AND_SHOWCASE'
		) THEN
			ALTER TYPE "WishlistTrackerInventoryScope" ADD VALUE 'COPIES_AND_SHOWCASE';
		END IF;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WishlistTrackerGeoScope') THEN
		CREATE TYPE "WishlistTrackerGeoScope" AS ENUM ('SAME_CITY', 'ANYWHERE');
	ELSE
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTrackerGeoScope' AND e.enumlabel = 'SAME_CITY'
		) THEN
			ALTER TYPE "WishlistTrackerGeoScope" ADD VALUE 'SAME_CITY';
		END IF;

		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'WishlistTrackerGeoScope' AND e.enumlabel = 'ANYWHERE'
		) THEN
			ALTER TYPE "WishlistTrackerGeoScope" ADD VALUE 'ANYWHERE';
		END IF;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TransactionGuideStepKey') THEN
		CREATE TYPE "TransactionGuideStepKey" AS ENUM (
			'DELIVERY_MODE',
			'MEETING_ZONE',
			'MEETING_PLACE',
			'MEETING_DATE',
			'MEETING_TIME',
			'DAY_STATUS',
			'DELIVERY_CONFIRMATION'
		);
	ELSE
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'DELIVERY_MODE'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'DELIVERY_MODE';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'MEETING_ZONE'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'MEETING_ZONE';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'MEETING_PLACE'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'MEETING_PLACE';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'MEETING_DATE'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'MEETING_DATE';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'MEETING_TIME'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'MEETING_TIME';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'DAY_STATUS'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'DAY_STATUS';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideStepKey' AND e.enumlabel = 'DELIVERY_CONFIRMATION'
		) THEN
			ALTER TYPE "TransactionGuideStepKey" ADD VALUE 'DELIVERY_CONFIRMATION';
		END IF;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TransactionGuideThreadStatus') THEN
		CREATE TYPE "TransactionGuideThreadStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');
	ELSE
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideThreadStatus' AND e.enumlabel = 'OPEN'
		) THEN
			ALTER TYPE "TransactionGuideThreadStatus" ADD VALUE 'OPEN';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideThreadStatus' AND e.enumlabel = 'COMPLETED'
		) THEN
			ALTER TYPE "TransactionGuideThreadStatus" ADD VALUE 'COMPLETED';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideThreadStatus' AND e.enumlabel = 'CANCELLED'
		) THEN
			ALTER TYPE "TransactionGuideThreadStatus" ADD VALUE 'CANCELLED';
		END IF;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TransactionGuideMessageKind') THEN
		CREATE TYPE "TransactionGuideMessageKind" AS ENUM ('SYSTEM_PROMPT', 'USER_SELECTION', 'SYSTEM_SUMMARY');
	ELSE
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideMessageKind' AND e.enumlabel = 'SYSTEM_PROMPT'
		) THEN
			ALTER TYPE "TransactionGuideMessageKind" ADD VALUE 'SYSTEM_PROMPT';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideMessageKind' AND e.enumlabel = 'USER_SELECTION'
		) THEN
			ALTER TYPE "TransactionGuideMessageKind" ADD VALUE 'USER_SELECTION';
		END IF;
		IF NOT EXISTS (
			SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'TransactionGuideMessageKind' AND e.enumlabel = 'SYSTEM_SUMMARY'
		) THEN
			ALTER TYPE "TransactionGuideMessageKind" ADD VALUE 'SYSTEM_SUMMARY';
		END IF;
	END IF;
END$$;

-- ================================================
-- NEW COLUMNS ALIGNMENT
-- ================================================
ALTER TABLE "UserProfile" ADD COLUMN IF NOT EXISTS "tokenBalance" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerMaxPurchaseAmount" DECIMAL(10,2);
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerMaxBidAmount" DECIMAL(10,2);
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerMaxOfferItems" INTEGER;
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerInventoryScope" "WishlistTrackerInventoryScope" NOT NULL DEFAULT 'COPIES_AND_SHOWCASE';
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerGeoScope" "WishlistTrackerGeoScope" NOT NULL DEFAULT 'SAME_CITY';
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerAllowAutoPurchase" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerAllowAutoBid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerAllowAutoTrade" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Wishlist" ADD COLUMN IF NOT EXISTS "TrackerLastRunAt" TIMESTAMP(3);

-- ================================================
-- NEW TABLES FOR GUIDED TRANSACTION COORDINATION
-- ================================================
CREATE TABLE IF NOT EXISTS "PublicMeetingPlace" (
	"Id" TEXT PRIMARY KEY,
	"Name" VARCHAR(180) NOT NULL,
	"City" VARCHAR(120) NOT NULL,
	"Zone" VARCHAR(120) NOT NULL,
	"Address" VARCHAR(255),
	"Latitude" DECIMAL(10,7),
	"Longitude" DECIMAL(10,7),
	"IsSponsored" BOOLEAN NOT NULL DEFAULT false,
	"SponsorLabel" VARCHAR(120),
	"IsActive" BOOLEAN NOT NULL DEFAULT true,
	"CreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	"UpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "TradingTransactionGuideThread" (
	"Id" TEXT PRIMARY KEY,
	"TransactionId" TEXT NOT NULL UNIQUE,
	"Status" "TransactionGuideThreadStatus" NOT NULL DEFAULT 'OPEN',
	"CurrentStep" "TransactionGuideStepKey" NOT NULL DEFAULT 'DELIVERY_MODE',
	"DeliveryMode" VARCHAR(64),
	"MeetingZone" VARCHAR(120),
	"MeetingPlaceId" TEXT,
	"MeetingPlaceText" VARCHAR(220),
	"MeetingDate" TIMESTAMP(3),
	"MeetingTimeSlot" VARCHAR(64),
	"LastEvent" VARCHAR(64),
	"FineApplied" BOOLEAN NOT NULL DEFAULT false,
	"CreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	"UpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "TradingTransactionGuideThread_TransactionId_fkey"
		FOREIGN KEY ("TransactionId") REFERENCES "TradingTransaction"("Id") ON DELETE CASCADE,
	CONSTRAINT "TradingTransactionGuideThread_MeetingPlaceId_fkey"
		FOREIGN KEY ("MeetingPlaceId") REFERENCES "PublicMeetingPlace"("Id") ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS "TradingTransactionGuideMessage" (
	"Id" TEXT PRIMARY KEY,
	"ThreadId" TEXT NOT NULL,
	"TransactionId" TEXT NOT NULL,
	"ActorId" TEXT,
	"StepKey" "TransactionGuideStepKey" NOT NULL,
	"Kind" "TransactionGuideMessageKind" NOT NULL,
	"PromptKey" VARCHAR(120),
	"SelectedValue" VARCHAR(220),
	"Payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
	"CreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "TradingTransactionGuideMessage_ThreadId_fkey"
		FOREIGN KEY ("ThreadId") REFERENCES "TradingTransactionGuideThread"("Id") ON DELETE CASCADE,
	CONSTRAINT "TradingTransactionGuideMessage_TransactionId_fkey"
		FOREIGN KEY ("TransactionId") REFERENCES "TradingTransaction"("Id") ON DELETE CASCADE,
	CONSTRAINT "TradingTransactionGuideMessage_ActorId_fkey"
		FOREIGN KEY ("ActorId") REFERENCES "Actor"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "PublicMeetingPlace_City_Zone_idx" ON "PublicMeetingPlace" ("City", "Zone");
CREATE INDEX IF NOT EXISTS "PublicMeetingPlace_IsSponsored_idx" ON "PublicMeetingPlace" ("IsSponsored");
CREATE INDEX IF NOT EXISTS "PublicMeetingPlace_IsActive_idx" ON "PublicMeetingPlace" ("IsActive");
CREATE INDEX IF NOT EXISTS "TradingTransactionGuideThread_Status_idx" ON "TradingTransactionGuideThread" ("Status");
CREATE INDEX IF NOT EXISTS "TradingTransactionGuideThread_CurrentStep_idx" ON "TradingTransactionGuideThread" ("CurrentStep");
CREATE INDEX IF NOT EXISTS "TradingTransactionGuideMessage_ThreadId_CreatedAt_idx" ON "TradingTransactionGuideMessage" ("ThreadId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "TradingTransactionGuideMessage_TransactionId_idx" ON "TradingTransactionGuideMessage" ("TransactionId");
CREATE INDEX IF NOT EXISTS "TradingTransactionGuideMessage_ActorId_idx" ON "TradingTransactionGuideMessage" ("ActorId");

-- ================================================
-- NOTIFICATION ENUM NEW VALUES
-- ================================================
DO $$
DECLARE
	enum_schema text;
	enum_type text;
BEGIN
	SELECT n.nspname, t.typname
	INTO enum_schema, enum_type
	FROM pg_type t
	JOIN pg_namespace n ON n.oid = t.typnamespace
	WHERE t.typname = 'NotificationType'
	LIMIT 1;

	IF enum_schema IS NULL OR enum_type IS NULL THEN
		CREATE TYPE "NotificationType" AS ENUM (
			'SUGGESTION_CREATED',
			'VOTE_RECEIVED',
			'SUGGESTION_CLOSED',
			'SUGGESTION_APPROVED',
			'SUGGESTION_REJECTED',
			'CHANGE_APPLIED',
			'PUBLISHER_REVIEW_REQUESTED',
			'SUGGESTION_MOVED_TO_COMMUNITY',
			'SUGGESTION_ESCALATED_SYSTEM',
			'SUGGESTION_ESCALATED_EXPERT',
			'OFFER_RECEIVED',
			'OFFER_ACCEPTED',
			'OFFER_REJECTED',
			'TRANSACTION_PENDING_CONFIRMATION',
			'TRANSACTION_COMPLETED',
			'TRANSACTION_CANCELLED',
			'TRANSACTION_DISPUTED_OPENED',
			'TRANSACTION_GUIDE_UPDATED',
			'TRACKER_MATCH_FOUND',
			'TRACKER_AUTO_ACTION_EXECUTED'
		);
		RETURN;
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRANSACTION_GUIDE_UPDATED'
	) THEN
		EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRANSACTION_GUIDE_UPDATED''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRACKER_MATCH_FOUND'
	) THEN
		EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRACKER_MATCH_FOUND''', enum_schema, enum_type);
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM pg_enum e
		JOIN pg_type t ON t.oid = e.enumtypid
		WHERE t.typname = 'NotificationType' AND e.enumlabel = 'TRACKER_AUTO_ACTION_EXECUTED'
	) THEN
		EXECUTE format('ALTER TYPE %I.%I ADD VALUE ''TRACKER_AUTO_ACTION_EXECUTED''', enum_schema, enum_type);
	END IF;
END$$;

-- ================================================
-- HARD RESET: KEEP ONLY USERS + INVENTORY + WIKI TEMPLATES
-- ================================================
DO $$
DECLARE
	target_tables text[] := ARRAY[
		'Notification',
		'NotificationPushToken',
		'GovernanceSuggestion',
		'GovernanceVote',
		'GovernanceActionLog',
		'TradingTransactionGuideMessage',
		'TradingTransactionGuideThread',
		'TradingDispute',
		'TradingTransfer',
		'TradingTransaction',
		'TradingOffer',
		'TradingGift',
		'Wishlist',
		'Reputation',
		'Review',
		'Friendship',
		'Post',
		'Clan',
		'PublicMeetingPlace'
	];
	existing_tables text;
BEGIN
	SELECT string_agg(format('"%s"', t), ', ')
	INTO existing_tables
	FROM unnest(target_tables) AS t
	WHERE EXISTS (
		SELECT 1
		FROM information_schema.tables it
		WHERE it.table_schema = 'public' AND it.table_name = t
	);

	IF existing_tables IS NOT NULL THEN
		EXECUTE 'TRUNCATE TABLE ' || existing_tables || ' RESTART IDENTITY CASCADE';
	END IF;
END$$;
