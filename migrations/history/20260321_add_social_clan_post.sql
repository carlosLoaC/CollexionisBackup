-- Adds missing Social domain tables requested for Supabase bootstrap.
-- Idempotent by design to allow safe re-execution.

CREATE TABLE IF NOT EXISTS "Clan" (
	"id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
	"ownerActorId" TEXT,
	"name" VARCHAR(200) NOT NULL,
	"slug" VARCHAR(220) NOT NULL,
	"description" TEXT,
	"imageUrl" VARCHAR(500),
	"bannerUrl" VARCHAR(500),
	"isPublic" BOOLEAN NOT NULL DEFAULT true,
	"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	"updatedAt" TIMESTAMP(3) NOT NULL,
	CONSTRAINT "Clan_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "Clan_ownerActorId_fkey" FOREIGN KEY ("ownerActorId") REFERENCES "Actor"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Clan_slug_key" ON "Clan"("slug");
CREATE INDEX IF NOT EXISTS "Clan_ownerActorId_idx" ON "Clan"("ownerActorId");
CREATE INDEX IF NOT EXISTS "Clan_createdAt_idx" ON "Clan"("createdAt");

CREATE TABLE IF NOT EXISTS "Post" (
	"id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
	"authorActorId" TEXT NOT NULL,
	"clanId" TEXT,
	"title" VARCHAR(220),
	"content" TEXT NOT NULL,
	"imageUrl" VARCHAR(500),
	"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	"updatedAt" TIMESTAMP(3) NOT NULL,
	CONSTRAINT "Post_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "Post_authorActorId_fkey" FOREIGN KEY ("authorActorId") REFERENCES "Actor"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
	CONSTRAINT "Post_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Post_authorActorId_idx" ON "Post"("authorActorId");
CREATE INDEX IF NOT EXISTS "Post_clanId_idx" ON "Post"("clanId");
CREATE INDEX IF NOT EXISTS "Post_createdAt_idx" ON "Post"("createdAt");
