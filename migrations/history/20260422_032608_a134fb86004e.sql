-- Economy & Payments module (beta scaffolding).
-- Prisma models at lib/src/prisma/shared.prisma (Economy* prefixed).
-- Note: prefixed to avoid collision with a pre-existing legacy Plan/Subscription
-- schema in the database. All new tables/enums live in the Economy* namespace.
-- Purpose: capture auditable telemetry for advisor/agent matching, plan
-- entitlements, payment funnel and achievements. Prices and token amounts are
-- intentionally nullable during beta; real numbers are decided later based on
-- tester data.

-- =============================================================================
-- Enums (Economy namespace)
-- =============================================================================
DO $$ BEGIN
  CREATE TYPE "EconomyPlanTier" AS ENUM ('FREE', 'PRO', 'ELITE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomyBillingCycle" AS ENUM ('LIFETIME', 'MONTHLY', 'ANNUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomySubscriptionStatus" AS ENUM ('ACTIVE', 'CANCELED', 'EXPIRED', 'PAUSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomyTokenLedgerReason" AS ENUM (
    'GRANT_MONTHLY',
    'GRANT_ACHIEVEMENT',
    'GRANT_ONBOARDING',
    'CONSUMPTION_ADVISOR_MATCH',
    'CONSUMPTION_AGENT_MATCH',
    'CONSUMPTION_MARKETPLACE_LIST',
    'ADJUSTMENT_MANUAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomyPaymentStatus" AS ENUM (
    'SANDBOX', 'PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REFUNDED', 'CANCELED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomyPaymentFunnelStep" AS ENUM (
    'CHECKOUT_OPENED',
    'METHOD_SELECTED',
    'PAYMENT_SUBMITTED',
    'PAYMENT_SUCCEEDED',
    'PAYMENT_FAILED',
    'CHECKOUT_ABANDONED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EconomyAchievementCode" AS ENUM (
    'PIONNER',
    'WIKI_FIRST_EDIT',
    'WIKI_TEN_APPROVED',
    'SUGGESTIONS_FIRST',
    'SUGGESTIONS_TEN_APPROVED',
    'INVENTORY_FIRST_ITEM',
    'INVENTORY_TEN_ITEMS',
    'TRADING_FIRST_COMPLETED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================================================
-- EconomyPlan catalogue
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyPlan" (
  "id"                    TEXT PRIMARY KEY,
  "Tier"                  "EconomyPlanTier" NOT NULL UNIQUE,
  "DisplayName"           VARCHAR(64) NOT NULL,
  "DescriptionKey"        VARCHAR(128) NOT NULL,
  "BillingCycle"          "EconomyBillingCycle" NOT NULL,
  "PriceUsd"              DECIMAL(10,2),
  "Currency"              VARCHAR(8) NOT NULL DEFAULT 'USD',
  "AITokensMonthly"       INTEGER,
  "AITokensGrantOnJoin"   INTEGER,
  "MaxCollections"        INTEGER,
  "MaxItemsPerCollection" INTEGER,
  "MarketplaceFeeBps"     INTEGER,
  "PrioritySupport"       BOOLEAN NOT NULL DEFAULT FALSE,
  "EarlyAccessFlags"      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "Version"               VARCHAR(32) NOT NULL DEFAULT '1.0.0',
  "EffectiveDate"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "IsActive"              BOOLEAN NOT NULL DEFAULT TRUE,
  "CreatedAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "UpdatedAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- EconomySubscription
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomySubscription" (
  "id"               TEXT PRIMARY KEY,
  "AuthUserId"       TEXT NOT NULL,
  "PlanId"           TEXT NOT NULL,
  "Status"           "EconomySubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "StartedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ExpiresAt"        TIMESTAMP(3),
  "RenewsAt"         TIMESTAMP(3),
  "CanceledAt"       TIMESTAMP(3),
  "CancelReason"     VARCHAR(255),
  "ExternalProvider" VARCHAR(32),
  "ExternalId"       VARCHAR(128),
  "Metadata"         JSONB,
  "CreatedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "UpdatedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EconomySubscription_PlanId_fkey"
    FOREIGN KEY ("PlanId") REFERENCES "EconomyPlan"("id") ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "EconomySubscription_AuthUserId_idx"        ON "EconomySubscription" ("AuthUserId");
CREATE INDEX IF NOT EXISTS "EconomySubscription_AuthUserId_Status_idx" ON "EconomySubscription" ("AuthUserId", "Status");
CREATE INDEX IF NOT EXISTS "EconomySubscription_PlanId_idx"            ON "EconomySubscription" ("PlanId");

-- =============================================================================
-- EconomyTokenLedger — auditable source of truth for advisor/agent consumption.
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyTokenLedger" (
  "id"              TEXT PRIMARY KEY,
  "AuthUserId"      TEXT NOT NULL,
  "Delta"           INTEGER NOT NULL,
  "BalanceAfter"    INTEGER NOT NULL,
  "Reason"          "EconomyTokenLedgerReason" NOT NULL,
  "Operation"       VARCHAR(64) NOT NULL,
  "BaseCostUsd"     DECIMAL(12,8),
  "FinalCostUsd"    DECIMAL(12,8),
  "RarityScore"     DOUBLE PRECISION,
  "SupplyRatio"     DOUBLE PRECISION,
  "VisibilityRatio" DOUBLE PRECISION,
  "Multipliers"     JSONB,
  "PricingVersion"  VARCHAR(32),
  "Metadata"        JSONB,
  "CreatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "EconomyTokenLedger_AuthUserId_CreatedAt_idx" ON "EconomyTokenLedger" ("AuthUserId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyTokenLedger_Reason_CreatedAt_idx"     ON "EconomyTokenLedger" ("Reason", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyTokenLedger_Operation_CreatedAt_idx"  ON "EconomyTokenLedger" ("Operation", "CreatedAt");

-- =============================================================================
-- EconomyAchievementUnlock — durable, auditable achievement grant record.
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyAchievementUnlock" (
  "id"            TEXT PRIMARY KEY,
  "AuthUserId"    TEXT NOT NULL,
  "Code"          "EconomyAchievementCode" NOT NULL,
  "Points"        INTEGER NOT NULL DEFAULT 0,
  "TokensGranted" INTEGER,
  "UnlockedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "Metadata"      JSONB
);

CREATE UNIQUE INDEX IF NOT EXISTS "EconomyAchievementUnlock_AuthUserId_Code_key" ON "EconomyAchievementUnlock" ("AuthUserId", "Code");
CREATE INDEX IF NOT EXISTS "EconomyAchievementUnlock_Code_UnlockedAt_idx"        ON "EconomyAchievementUnlock" ("Code", "UnlockedAt");

-- =============================================================================
-- EconomyPaymentIntent
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyPaymentIntent" (
  "id"                TEXT PRIMARY KEY,
  "AuthUserId"        TEXT NOT NULL,
  "SubscriptionId"    TEXT,
  "Status"            "EconomyPaymentStatus" NOT NULL DEFAULT 'SANDBOX',
  "AmountCents"       INTEGER NOT NULL,
  "Currency"          VARCHAR(8) NOT NULL DEFAULT 'USD',
  "Provider"          VARCHAR(32) NOT NULL DEFAULT 'stripe',
  "ProviderIntentId"  VARCHAR(128),
  "PaymentMethod"     VARCHAR(32),
  "ClientCountry"     VARCHAR(4),
  "FailureReason"     VARCHAR(255),
  "Metadata"          JSONB,
  "CreatedAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "UpdatedAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "EconomyPaymentIntent_AuthUserId_CreatedAt_idx" ON "EconomyPaymentIntent" ("AuthUserId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyPaymentIntent_Status_CreatedAt_idx"     ON "EconomyPaymentIntent" ("Status", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyPaymentIntent_ProviderIntentId_idx"     ON "EconomyPaymentIntent" ("ProviderIntentId");

-- =============================================================================
-- EconomyPaymentFunnelEvent — telemetry for willingness-to-pay analysis.
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyPaymentFunnelEvent" (
  "id"              TEXT PRIMARY KEY,
  "AuthUserId"      TEXT,
  "PaymentIntentId" TEXT,
  "Step"            "EconomyPaymentFunnelStep" NOT NULL,
  "PlanId"          TEXT,
  "AmountCents"     INTEGER,
  "Currency"        VARCHAR(8),
  "PaymentMethod"   VARCHAR(32),
  "ClientCountry"   VARCHAR(4),
  "IpHash"          VARCHAR(64),
  "UserAgent"       VARCHAR(255),
  "DurationMs"      INTEGER,
  "Metadata"        JSONB,
  "CreatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EconomyPaymentFunnelEvent_PaymentIntentId_fkey"
    FOREIGN KEY ("PaymentIntentId") REFERENCES "EconomyPaymentIntent"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "EconomyPaymentFunnelEvent_AuthUserId_CreatedAt_idx" ON "EconomyPaymentFunnelEvent" ("AuthUserId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyPaymentFunnelEvent_Step_CreatedAt_idx"       ON "EconomyPaymentFunnelEvent" ("Step", "CreatedAt");
CREATE INDEX IF NOT EXISTS "EconomyPaymentFunnelEvent_PaymentIntentId_idx"      ON "EconomyPaymentFunnelEvent" ("PaymentIntentId");

-- =============================================================================
-- EconomyInvoice
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyInvoice" (
  "id"              TEXT PRIMARY KEY,
  "AuthUserId"      TEXT NOT NULL,
  "SubscriptionId"  TEXT,
  "PaymentIntentId" TEXT,
  "Number"          VARCHAR(32) NOT NULL UNIQUE,
  "AmountCents"     INTEGER NOT NULL,
  "TaxCents"        INTEGER NOT NULL DEFAULT 0,
  "TotalCents"      INTEGER NOT NULL,
  "Currency"        VARCHAR(8) NOT NULL DEFAULT 'USD',
  "IssuedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "PaidAt"          TIMESTAMP(3),
  "PdfUrl"          VARCHAR(512),
  "Metadata"        JSONB,
  CONSTRAINT "EconomyInvoice_SubscriptionId_fkey"
    FOREIGN KEY ("SubscriptionId") REFERENCES "EconomySubscription"("id") ON DELETE SET NULL,
  CONSTRAINT "EconomyInvoice_PaymentIntentId_fkey"
    FOREIGN KEY ("PaymentIntentId") REFERENCES "EconomyPaymentIntent"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "EconomyInvoice_AuthUserId_IssuedAt_idx" ON "EconomyInvoice" ("AuthUserId", "IssuedAt");
CREATE INDEX IF NOT EXISTS "EconomyInvoice_SubscriptionId_idx"      ON "EconomyInvoice" ("SubscriptionId");

-- =============================================================================
-- EconomyShippingQuote (scaffold only — shipping integrations are post-beta)
-- =============================================================================
CREATE TABLE IF NOT EXISTS "EconomyShippingQuote" (
  "id"                 TEXT PRIMARY KEY,
  "FromCity"           VARCHAR(128),
  "FromCountry"        VARCHAR(4),
  "ToCity"             VARCHAR(128),
  "ToCountry"          VARCHAR(4),
  "WeightGrams"        INTEGER,
  "SizeCategory"       VARCHAR(32),
  "Carrier"            VARCHAR(64),
  "EstimatedCostCents" INTEGER,
  "Currency"           VARCHAR(8) NOT NULL DEFAULT 'USD',
  "EstimatedDays"      INTEGER,
  "Payer"              VARCHAR(16),
  "Metadata"           JSONB,
  "CreatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "EconomyShippingQuote_FromCountry_ToCountry_idx" ON "EconomyShippingQuote" ("FromCountry", "ToCountry");

-- =============================================================================
-- Seed plans (beta values — prices deferred until tester data is analysed).
-- =============================================================================
INSERT INTO "EconomyPlan" ("id", "Tier", "DisplayName", "DescriptionKey", "BillingCycle", "Currency", "EarlyAccessFlags", "Version", "EffectiveDate", "IsActive")
VALUES
  (gen_random_uuid()::text, 'FREE',  'Free',  'plans.free.description',  'MONTHLY', 'USD', ARRAY[]::TEXT[], '1.0.0', CURRENT_TIMESTAMP, TRUE),
  (gen_random_uuid()::text, 'PRO',   'Pro',   'plans.pro.description',   'MONTHLY', 'USD', ARRAY[]::TEXT[], '1.0.0', CURRENT_TIMESTAMP, TRUE),
  (gen_random_uuid()::text, 'ELITE', 'Elite', 'plans.elite.description', 'MONTHLY', 'USD', ARRAY[]::TEXT[], '1.0.0', CURRENT_TIMESTAMP, TRUE)
ON CONFLICT ("Tier") DO NOTHING;
