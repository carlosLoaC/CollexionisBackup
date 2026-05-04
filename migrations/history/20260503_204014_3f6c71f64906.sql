-- Align Social domain schema with current service runtime.
-- Idempotent migration: safe to re-run.

-- 1) Ensure enum used by ClanMember exists.
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ClanRole') THEN
		CREATE TYPE "ClanRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');
	END IF;
END$$;

-- 2) Ensure Social tables required by feed + clans endpoints exist.
CREATE TABLE IF NOT EXISTS "SystemPost" (
	"id"                  TEXT            PRIMARY KEY,
	"templateKey"         VARCHAR(120)    NOT NULL,
	"templateData"        JSONB           NOT NULL DEFAULT '{}'::jsonb,
	"targetActorId"       TEXT,
	"relatedItemId"       TEXT,
	"relatedCollectionId" TEXT,
	"title"               VARCHAR(220),
	"renderedBody"        TEXT            NOT NULL,
	"imageUrl"            VARCHAR(500),
	"createdAt"           TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ClanMember" (
	"id"       TEXT       NOT NULL DEFAULT gen_random_uuid()::text,
	"clanId"   TEXT       NOT NULL,
	"actorId"  TEXT       NOT NULL,
	"role"     "ClanRole" NOT NULL DEFAULT 'MEMBER',
	"joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "ClanMember_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "ClanMember_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 3) Ensure missing columns used by social runtime scoring and DTOs.
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "likesCount" INT NOT NULL DEFAULT 0;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "commentsCount" INT NOT NULL DEFAULT 0;
ALTER TABLE "Clan" ADD COLUMN IF NOT EXISTS "membersCount" INT NOT NULL DEFAULT 0;
ALTER TABLE "Clan" ADD COLUMN IF NOT EXISTS "maxMembers" INT;

-- 4) Ensure indexes expected by query paths.
CREATE UNIQUE INDEX IF NOT EXISTS "ClanMember_actorId_key" ON "ClanMember"("actorId");
CREATE INDEX IF NOT EXISTS "ClanMember_clanId_idx" ON "ClanMember"("clanId");
CREATE INDEX IF NOT EXISTS "Clan_isPublic_createdAt_idx" ON "Clan"("isPublic", "createdAt");
CREATE INDEX IF NOT EXISTS "SystemPost_targetActorId_idx" ON "SystemPost"("targetActorId");
CREATE INDEX IF NOT EXISTS "SystemPost_templateKey_idx" ON "SystemPost"("templateKey");
CREATE INDEX IF NOT EXISTS "SystemPost_createdAt_idx" ON "SystemPost"("createdAt");
