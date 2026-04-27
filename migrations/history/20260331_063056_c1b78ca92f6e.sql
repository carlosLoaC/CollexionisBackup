
-- ==========================================================================
-- FORENSIC MIGRATION — Phase 2
-- Análisis completo y alineación de toda la base de datos.
-- ==========================================================================

-- --------------------------------------------------------------------------
-- 1. Notification: hacer suggestionId nullable + nuevas columnas de contexto
-- --------------------------------------------------------------------------
ALTER TABLE "Notification" ALTER COLUMN "suggestionId" DROP NOT NULL;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "metadata"      JSONB;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "referenceId"   TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "referenceType" TEXT;

-- --------------------------------------------------------------------------
-- 2. TradingGift: añadir referencia al activo que se regala
-- --------------------------------------------------------------------------
ALTER TABLE "TradingGift" ADD COLUMN IF NOT EXISTS "AssetType"     TEXT;
ALTER TABLE "TradingGift" ADD COLUMN IF NOT EXISTS "AssetRecordId" TEXT;

-- --------------------------------------------------------------------------
-- 3. Review: vincular a transacción verificada
-- --------------------------------------------------------------------------
ALTER TABLE "Review" ADD COLUMN IF NOT EXISTS "TransactionId" TEXT;
ALTER TABLE "Review" ADD COLUMN IF NOT EXISTS "IsVerified"    BOOLEAN NOT NULL DEFAULT FALSE;

-- --------------------------------------------------------------------------
-- 4. Post: contadores denormalizados
-- --------------------------------------------------------------------------
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "likesCount"    INT NOT NULL DEFAULT 0;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "commentsCount" INT NOT NULL DEFAULT 0;

-- --------------------------------------------------------------------------
-- 5. Clan: contador de miembros denormalizado
-- --------------------------------------------------------------------------
ALTER TABLE "Clan" ADD COLUMN IF NOT EXISTS "membersCount" INT NOT NULL DEFAULT 0;
ALTER TABLE "Clan" ADD COLUMN IF NOT EXISTS "maxMembers"   INT;

-- --------------------------------------------------------------------------
-- 6. UserProfile: imagen de portada (cover/banner)
-- --------------------------------------------------------------------------
ALTER TABLE "UserProfile" ADD COLUMN IF NOT EXISTS "coverUrl" TEXT;

-- --------------------------------------------------------------------------
-- 7. Achievement: categoría y corregir rarity a columna tipada
-- --------------------------------------------------------------------------
ALTER TABLE "Achievement" ADD COLUMN IF NOT EXISTS "category" VARCHAR(100);
ALTER TABLE "Achievement" ADD COLUMN IF NOT EXISTS "conditions" JSONB NOT NULL DEFAULT '{}';
-- Migrar la columna rarity de String a usar el enum Rarity
-- Primero convertir los valores de texto a los valores del enum @map()
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_name = 'Achievement' AND column_name = 'rarityEnum'
	) THEN
		ALTER TABLE "Achievement" ADD COLUMN "rarityEnum" TEXT;
		UPDATE "Achievement" SET "rarityEnum" = "rarity";
		ALTER TABLE "Achievement" DROP COLUMN IF EXISTS "rarity";
		ALTER TABLE "Achievement" RENAME COLUMN "rarityEnum" TO "rarity";
	END IF;
END $$;

-- --------------------------------------------------------------------------
-- 8. ItemVersion: corregir numberingType a usar el enum NumberingType
-- --------------------------------------------------------------------------
-- La columna ya es VARCHAR — compatible con los valores del enum (NUMBERED/ALPHANUMERIC/NONE/CUSTOM)
-- Solo renombramos para claridad semántica; el mapeo de Prisma lo gestiona

-- --------------------------------------------------------------------------
-- 9. PushToken: añadir plataforma normalizada
-- --------------------------------------------------------------------------
ALTER TABLE "PushToken" ADD COLUMN IF NOT EXISTS "deviceId"     TEXT;
ALTER TABLE "PushToken" ADD COLUMN IF NOT EXISTS "appVersion"   VARCHAR(20);
ALTER TABLE "PushToken" ADD COLUMN IF NOT EXISTS "isActive"     BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "PushToken" ADD COLUMN IF NOT EXISTS "lastSeenAt"   TIMESTAMPTZ;

-- --------------------------------------------------------------------------
-- 10. Actor: añadir campo nickname único
-- --------------------------------------------------------------------------
ALTER TABLE "Actor" ADD COLUMN IF NOT EXISTS "nickname" VARCHAR(30);
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_indexes WHERE tablename = 'Actor' AND indexname = 'Actor_nickname_key'
	) THEN
		CREATE UNIQUE INDEX "Actor_nickname_key" ON "Actor"("nickname") WHERE "nickname" IS NOT NULL;
	END IF;
END $$;

-- --------------------------------------------------------------------------
-- 11. TradingOffer: GIN index para búsqueda en array OfferedUserItemIds
-- --------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "idx_tradingoffer_offereduseritemids_gin"
	ON "TradingOffer" USING GIN ("OfferedUserItemIds");

-- --------------------------------------------------------------------------
-- 12. CREATE TABLE TradingListing — listados del marketplace
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TradingListing" (
	"Id"              UUID        NOT NULL DEFAULT gen_random_uuid(),
	"AssetType"       TEXT        NOT NULL,
	"AssetRecordId"   TEXT        NOT NULL,
	"OwnerId"         TEXT        NOT NULL,
	"MarketType"      TEXT        NOT NULL,
	"Status"          TEXT        NOT NULL DEFAULT 'Active',
	"AskingPrice"     DECIMAL(10,2),
	"MinimumOffer"    DECIMAL(10,2),
	"Currency"        CHAR(3)     NOT NULL DEFAULT 'USD',
	"Description"     TEXT,
	"ExpiresAt"       TIMESTAMPTZ,
	"ViewsCount"      INT         NOT NULL DEFAULT 0,
	"OffersCount"     INT         NOT NULL DEFAULT 0,
	"SoldAt"          TIMESTAMPTZ,
	"SoldToUserId"    TEXT,
	"SoldPrice"       DECIMAL(10,2),
	"SoldCurrency"    CHAR(3),
	"CreatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	"UpdatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "TradingListing_pkey" PRIMARY KEY ("Id")
);

CREATE INDEX IF NOT EXISTS "idx_tradinglisting_ownerid"          ON "TradingListing" ("OwnerId");
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_assettype_id"     ON "TradingListing" ("AssetType", "AssetRecordId");
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_status"           ON "TradingListing" ("Status");
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_markettype_status" ON "TradingListing" ("MarketType", "Status");
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_status_createdat" ON "TradingListing" ("Status", "CreatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_ownerid_status"   ON "TradingListing" ("OwnerId", "Status");

-- --------------------------------------------------------------------------
-- 13. CREATE TABLE Follow — grafo social unidireccional
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Follow" (
	"Id"               UUID        NOT NULL DEFAULT gen_random_uuid(),
	"FollowerActorId"  TEXT        NOT NULL,
	"FollowingActorId" TEXT        NOT NULL,
	"CreatedAt"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "Follow_pkey"    PRIMARY KEY ("Id"),
	CONSTRAINT "Follow_uq"      UNIQUE ("FollowerActorId", "FollowingActorId")
);

CREATE INDEX IF NOT EXISTS "idx_follow_follower"  ON "Follow" ("FollowerActorId");
CREATE INDEX IF NOT EXISTS "idx_follow_following" ON "Follow" ("FollowingActorId");
CREATE INDEX IF NOT EXISTS "idx_follow_follower_createdat"  ON "Follow" ("FollowerActorId", "CreatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_follow_following_createdat" ON "Follow" ("FollowingActorId", "CreatedAt" DESC);

-- --------------------------------------------------------------------------
-- 14. CREATE TABLE PostLike — likes de publicaciones
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "PostLike" (
	"Id"        UUID        NOT NULL DEFAULT gen_random_uuid(),
	"PostId"    TEXT        NOT NULL,
	"ActorId"   TEXT        NOT NULL,
	"CreatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "PostLike_pkey" PRIMARY KEY ("Id"),
	CONSTRAINT "PostLike_uq"   UNIQUE ("PostId", "ActorId")
);

CREATE INDEX IF NOT EXISTS "idx_postlike_postid"   ON "PostLike" ("PostId");
CREATE INDEX IF NOT EXISTS "idx_postlike_actorid"  ON "PostLike" ("ActorId");

-- --------------------------------------------------------------------------
-- 15. CREATE TABLE PostComment — comentarios de publicaciones
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "PostComment" (
	"Id"              UUID        NOT NULL DEFAULT gen_random_uuid(),
	"PostId"          TEXT        NOT NULL,
	"AuthorActorId"   TEXT        NOT NULL,
	"Content"         VARCHAR(2000) NOT NULL,
	"ParentCommentId" TEXT,
	"likesCount"      INT         NOT NULL DEFAULT 0,
	"CreatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	"UpdatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT "PostComment_pkey" PRIMARY KEY ("Id")
);

CREATE INDEX IF NOT EXISTS "idx_postcomment_postid"           ON "PostComment" ("PostId");
CREATE INDEX IF NOT EXISTS "idx_postcomment_actorid"          ON "PostComment" ("AuthorActorId");
CREATE INDEX IF NOT EXISTS "idx_postcomment_postid_createdat" ON "PostComment" ("PostId", "CreatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_postcomment_parentid"         ON "PostComment" ("ParentCommentId") WHERE "ParentCommentId" IS NOT NULL;

-- --------------------------------------------------------------------------
-- 16. Nuevos índices de rendimiento para consultas frecuentes de mobile
-- --------------------------------------------------------------------------
-- Inventario: paginación de marketplace (UserId + Status + ListedAt)
CREATE INDEX IF NOT EXISTS "idx_usercollection_userid_status_listedat"
	ON "UserCollection" ("UserId", "Status", "ListedAt" DESC)
	WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction');

CREATE INDEX IF NOT EXISTS "idx_useritem_userid_status_listedat"
	ON "UserItem" ("UserId", "Status", "ListedAt" DESC)
	WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction');

CREATE INDEX IF NOT EXISTS "idx_useritemversion_userid_status_listedat"
	ON "UserItemVersion" ("UserId", "Status", "ListedAt" DESC)
	WHERE "Status" IN ('ForSale', 'ForTrade', 'ForAuction');

-- Wishlist: items con tracker activo por usuario (para pantalla de watchlist mobile)
CREATE INDEX IF NOT EXISTS "idx_wishlist_actorid_trackerenabled"
	ON "Wishlist" ("ActorId", "TrackerEnabled");

-- Notification: consulta de bandeja principal (recipientId + status + type)
CREATE INDEX IF NOT EXISTS "idx_notification_recipientid_type_status"
	ON "Notification" ("recipientId", "type", "status");

-- Notification: lookup por referenceId para deduplicación
CREATE INDEX IF NOT EXISTS "idx_notification_referenceid"
	ON "Notification" ("referenceId") WHERE "referenceId" IS NOT NULL;

-- Follow: conteos rápidos
CREATE INDEX IF NOT EXISTS "idx_follow_followingactorid_follower"
	ON "Follow" ("FollowingActorId", "FollowerActorId");

-- Review: verificar si usuario ya dejó review en esta transacción
CREATE INDEX IF NOT EXISTS "idx_review_transactionid"
	ON "Review" ("TransactionId") WHERE "TransactionId" IS NOT NULL;

-- TradingListing: búsqueda por precio
CREATE INDEX IF NOT EXISTS "idx_tradinglisting_markettype_status_price"
	ON "TradingListing" ("MarketType", "Status", "AskingPrice")
	WHERE "Status" = 'Active';

-- --------------------------------------------------------------------------
-- 17. ANALYZE en todas las tablas modificadas
-- --------------------------------------------------------------------------
ANALYZE "Notification";
ANALYZE "TradingGift";
ANALYZE "Review";
ANALYZE "Post";
ANALYZE "Clan";
ANALYZE "UserProfile";
ANALYZE "Achievement";
ANALYZE "TradingOffer";
ANALYZE "Actor";
ANALYZE "PushToken";
ANALYZE "UserCollection";
ANALYZE "UserItem";
ANALYZE "UserItemVersion";
ANALYZE "Wishlist";
