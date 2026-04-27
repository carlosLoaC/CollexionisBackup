-- SystemPost: editorial / programmatic cards in the composed feed.
-- The Prisma model lives at lib/src/prisma/shared.prisma:1353 and is
-- consumed by services/domains/social/src/feed/feed.service.ts (via
-- prisma.systemPost.findMany). Without this table the composed feed
-- endpoint returns 500 and the mobile Home shows "Algo salió mal".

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

CREATE INDEX IF NOT EXISTS "SystemPost_targetActorId_idx" ON "SystemPost" ("targetActorId");
CREATE INDEX IF NOT EXISTS "SystemPost_templateKey_idx"   ON "SystemPost" ("templateKey");
CREATE INDEX IF NOT EXISTS "SystemPost_createdAt_idx"     ON "SystemPost" ("createdAt");
