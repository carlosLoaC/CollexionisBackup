-- Phase 1: Market price + rarity + transaction settled price + audit tables.

ALTER TABLE "Collection"
  ADD COLUMN IF NOT EXISTS "marketPriceMedian"      DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "marketPriceCurrency"    CHAR(3),
  ADD COLUMN IF NOT EXISTS "marketStatsUpdatedAt"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionAt"      TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionPrice"   DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "lastTransactionCurrency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "totalOwners"            INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalListings"          INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "popularityScore"        DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rarityScoreUpdatedAt"   TIMESTAMP(3);

ALTER TABLE "Item"
  ADD COLUMN IF NOT EXISTS "marketPriceMedian"      DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "marketPriceCurrency"    CHAR(3),
  ADD COLUMN IF NOT EXISTS "marketStatsUpdatedAt"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionAt"      TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionPrice"   DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "lastTransactionCurrency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "totalOwners"            INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalListings"          INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "popularityScore"        DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rarityScoreUpdatedAt"   TIMESTAMP(3);

ALTER TABLE "ItemVersion"
  ADD COLUMN IF NOT EXISTS "marketPriceMedian"      DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "marketPriceCurrency"    CHAR(3),
  ADD COLUMN IF NOT EXISTS "marketStatsUpdatedAt"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionAt"      TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastTransactionPrice"   DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "lastTransactionCurrency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "rarityScoreUpdatedAt"   TIMESTAMP(3);

ALTER TABLE "TradingTransaction"
  ADD COLUMN IF NOT EXISTS "SettledPrice"          DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "SettledCurrency"       CHAR(3),
  ADD COLUMN IF NOT EXISTS "SettledAt"             TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "CollectionId"          TEXT,
  ADD COLUMN IF NOT EXISTS "ItemId"                TEXT,
  ADD COLUMN IF NOT EXISTS "ItemVersionId"         TEXT,
  ADD COLUMN IF NOT EXISTS "HasUnresolvedDispute"  BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "TradingTransaction_Status_CompletedAt_idx"        ON "TradingTransaction" ("Status", "CompletedAt");
CREATE INDEX IF NOT EXISTS "TradingTransaction_ItemId_CompletedAt_idx"        ON "TradingTransaction" ("ItemId", "CompletedAt");
CREATE INDEX IF NOT EXISTS "TradingTransaction_ItemVersionId_CompletedAt_idx" ON "TradingTransaction" ("ItemVersionId", "CompletedAt");
CREATE INDEX IF NOT EXISTS "TradingTransaction_CollectionId_CompletedAt_idx"  ON "TradingTransaction" ("CollectionId", "CompletedAt");
CREATE INDEX IF NOT EXISTS "TradingTransaction_Type_Status_idx"               ON "TradingTransaction" ("Type", "Status");

DO $MIG$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TemplateAuditEntityType') THEN
    CREATE TYPE "TemplateAuditEntityType" AS ENUM ('COLLECTION', 'ITEM', 'ITEM_VERSION');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TemplateAuditActorType') THEN
    CREATE TYPE "TemplateAuditActorType" AS ENUM ('USER', 'SYSTEM', 'AUTOMATIC');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TemplateAuditSource') THEN
    CREATE TYPE "TemplateAuditSource" AS ENUM ('DIRECT', 'SUGGESTION', 'AGGREGATION', 'INVENTORY_COMPLETION', 'TRANSACTION_HOOK', 'CRON');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AdminActionSeverity') THEN
    CREATE TYPE "AdminActionSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');
  END IF;
END
$MIG$;

CREATE TABLE IF NOT EXISTS "TemplateChangeAudit" (
  "Id"             TEXT PRIMARY KEY,
  "EntityType"     "TemplateAuditEntityType" NOT NULL,
  "EntityId"       TEXT NOT NULL,
  "Field"          VARCHAR(120) NOT NULL,
  "PreviousValue"  JSONB,
  "NewValue"       JSONB,
  "ActorId"        TEXT,
  "ActorType"      "TemplateAuditActorType" NOT NULL DEFAULT 'USER',
  "Source"         "TemplateAuditSource" NOT NULL DEFAULT 'DIRECT',
  "SuggestionId"   TEXT,
  "TransactionId"  TEXT,
  "Reason"         VARCHAR(500),
  "Metadata"       JSONB,
  "CreatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_EntityType_EntityId_CreatedAt_idx" ON "TemplateChangeAudit" ("EntityType", "EntityId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_Source_CreatedAt_idx"               ON "TemplateChangeAudit" ("Source", "CreatedAt");
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_ActorId_CreatedAt_idx"              ON "TemplateChangeAudit" ("ActorId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_SuggestionId_idx"                   ON "TemplateChangeAudit" ("SuggestionId");
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_TransactionId_idx"                  ON "TemplateChangeAudit" ("TransactionId");

CREATE TABLE IF NOT EXISTS "AdminActionAudit" (
  "Id"               TEXT PRIMARY KEY,
  "AdminActorId"     TEXT NOT NULL,
  "Action"           VARCHAR(120) NOT NULL,
  "TargetEntityType" VARCHAR(80),
  "TargetEntityId"   TEXT,
  "PreviousState"    JSONB,
  "NewState"         JSONB,
  "Reason"           VARCHAR(1000),
  "Severity"         "AdminActionSeverity" NOT NULL DEFAULT 'INFO',
  "IpAddress"        VARCHAR(64),
  "UserAgent"        VARCHAR(500),
  "Metadata"         JSONB,
  "CreatedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "AdminActionAudit_AdminActorId_CreatedAt_idx"       ON "AdminActionAudit" ("AdminActorId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "AdminActionAudit_Action_CreatedAt_idx"             ON "AdminActionAudit" ("Action", "CreatedAt");
CREATE INDEX IF NOT EXISTS "AdminActionAudit_Target_idx"                       ON "AdminActionAudit" ("TargetEntityType", "TargetEntityId");
CREATE INDEX IF NOT EXISTS "AdminActionAudit_Severity_CreatedAt_idx"           ON "AdminActionAudit" ("Severity", "CreatedAt");
