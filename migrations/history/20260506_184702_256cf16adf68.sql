-- Content reports — user-submitted reports against catalog entities.
-- Similarity-first pipeline reuses governance review machinery.

DO $$ BEGIN
  CREATE TYPE "ContentReportEntityType" AS ENUM (
    'COLLECTION',
    'ITEM',
    'ITEM_VERSION',
    'COLLECTION_TAG',
    'COLLECTION_TYPE',
    'PUBLISHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ContentReportReason" AS ENUM (
    'COPY_OF_ORIGINAL',
    'RULES_INFRINGEMENT',
    'INAPPROPRIATE_CONTENT',
    'SPAM_OR_LOW_QUALITY',
    'WRONG_DATA',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ContentReportStatus" AS ENUM (
    'PENDING',
    'AUTO_RESOLVED',
    'ESCALATED_COMMUNITY',
    'ESCALATED_EXPERT',
    'RESOLVED_VALID',
    'RESOLVED_INVALID',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "ContentReport" (
  "Id"                  TEXT PRIMARY KEY,
  "EntityType"          "ContentReportEntityType" NOT NULL,
  "EntityId"            TEXT NOT NULL,
  "ReporterActorId"     TEXT NOT NULL,
  "Reason"              "ContentReportReason" NOT NULL,
  "OriginalEntityType"  "ContentReportEntityType",
  "OriginalEntityId"    TEXT,
  "Description"         VARCHAR(2000),
  "Status"              "ContentReportStatus" NOT NULL DEFAULT 'PENDING',
  "AggregateCount"      INTEGER NOT NULL DEFAULT 1,
  "ResolvedAt"          TIMESTAMP(3),
  "ResolvedByActorId"   TEXT,
  "ResolutionNotes"     VARCHAR(2000),
  "CreatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "UpdatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ContentReport_Entity_idx"
  ON "ContentReport" ("EntityType", "EntityId");
CREATE INDEX IF NOT EXISTS "ContentReport_Reporter_Created_idx"
  ON "ContentReport" ("ReporterActorId", "CreatedAt");
CREATE INDEX IF NOT EXISTS "ContentReport_Status_Created_idx"
  ON "ContentReport" ("Status", "CreatedAt");
CREATE INDEX IF NOT EXISTS "ContentReport_Reason_Status_idx"
  ON "ContentReport" ("Reason", "Status");
CREATE INDEX IF NOT EXISTS "ContentReport_Entity_Reason_Status_idx"
  ON "ContentReport" ("EntityType", "EntityId", "Reason", "Status");
