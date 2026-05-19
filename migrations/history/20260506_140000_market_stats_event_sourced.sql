-- Market stats event-sourced refactor
-- Adds incremental accumulators on catalog templates and Status on TemplateChangeAudit.

-- 1. New status enum for TemplateChangeAudit
DO $$ BEGIN
  CREATE TYPE "TemplateAuditStatus" AS ENUM ('PENDING', 'APPROVED', 'AUTO', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Acumuladores en Collection
ALTER TABLE "Collection"
  ADD COLUMN IF NOT EXISTS "totalTransactionsCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalVolumeTraded" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstTransactionAt" TIMESTAMP(3);

-- 3. Acumuladores en Item
ALTER TABLE "Item"
  ADD COLUMN IF NOT EXISTS "totalTransactionsCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalVolumeTraded" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstTransactionAt" TIMESTAMP(3);

-- 4. Acumuladores en ItemVersion
ALTER TABLE "ItemVersion"
  ADD COLUMN IF NOT EXISTS "totalTransactionsCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalVolumeTraded" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstTransactionAt" TIMESTAMP(3);

-- 5. Status + reviewer fields en TemplateChangeAudit
ALTER TABLE "TemplateChangeAudit"
  ADD COLUMN IF NOT EXISTS "Status" "TemplateAuditStatus" NOT NULL DEFAULT 'AUTO',
  ADD COLUMN IF NOT EXISTS "ReviewedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "ReviewedAt" TIMESTAMP(3);

-- 6. Indexes nuevos para Wiki queries
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_Entity_Status_Created_idx"
  ON "TemplateChangeAudit" ("EntityType", "EntityId", "Status", "CreatedAt");
CREATE INDEX IF NOT EXISTS "TemplateChangeAudit_Status_Created_idx"
  ON "TemplateChangeAudit" ("Status", "CreatedAt");
