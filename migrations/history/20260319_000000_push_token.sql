-- Push Token registry for Expo push notifications
-- Each row represents a device token registered by an actor.

CREATE TABLE IF NOT EXISTS "PushToken" (
  "id"        TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
  "actorId"   TEXT        NOT NULL,
  "token"     TEXT        NOT NULL,
  "platform"  TEXT        NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "PushToken_pkey"      PRIMARY KEY ("id"),
  CONSTRAINT "PushToken_token_key" UNIQUE ("token")
);

CREATE INDEX IF NOT EXISTS "PushToken_actorId_idx" ON "PushToken" ("actorId");
