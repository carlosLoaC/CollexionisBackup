ALTER TABLE "UserSettings"
  ADD COLUMN IF NOT EXISTS "preferredCurrency" CHAR(3) NOT NULL DEFAULT 'USD';

ALTER TABLE "UserCollection"
  ADD COLUMN IF NOT EXISTS "Nickname" VARCHAR(255);

ALTER TABLE "UserItem"
  ADD COLUMN IF NOT EXISTS "Nickname" VARCHAR(255);

ALTER TABLE "UserItemVersion"
  ADD COLUMN IF NOT EXISTS "Nickname" VARCHAR(255);

WITH ordered AS (
  SELECT "Id", ROW_NUMBER() OVER (
    PARTITION BY "UserId", "CollectionId" ORDER BY "CreatedAt", "Id"
  ) AS rn
  FROM "UserCollection"
)
UPDATE "UserCollection" uc
SET "Nickname" = 'copia ' || ordered.rn
FROM ordered
WHERE uc."Id" = ordered."Id"
  AND (uc."Nickname" IS NULL OR uc."Nickname" = '');

WITH ordered AS (
  SELECT "Id", ROW_NUMBER() OVER (
    PARTITION BY "UserId", "ItemId" ORDER BY "CreatedAt", "Id"
  ) AS rn
  FROM "UserItem"
)
UPDATE "UserItem" ui
SET "Nickname" = 'copia ' || ordered.rn
FROM ordered
WHERE ui."Id" = ordered."Id"
  AND (ui."Nickname" IS NULL OR ui."Nickname" = '');

WITH ordered AS (
  SELECT "Id", ROW_NUMBER() OVER (
    PARTITION BY "UserId", "ItemVersionId" ORDER BY "CreatedAt", "Id"
  ) AS rn
  FROM "UserItemVersion"
)
UPDATE "UserItemVersion" uiv
SET "Nickname" = 'copia ' || ordered.rn
FROM ordered
WHERE uiv."Id" = ordered."Id"
  AND (uiv."Nickname" IS NULL OR uiv."Nickname" = '');

CREATE TABLE IF NOT EXISTS "OrganizationSettings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'en',
  "theme" "Theme" NOT NULL DEFAULT 'SYSTEM',
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "preferredCurrency" CHAR(3) NOT NULL DEFAULT 'USD',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE "OrganizationSettings"
  ADD COLUMN IF NOT EXISTS "preferredCurrency" CHAR(3) NOT NULL DEFAULT 'USD';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'OrganizationSettings_organizationId_fkey'
      AND conrelid = '"OrganizationSettings"'::regclass
  ) THEN
    ALTER TABLE "OrganizationSettings"
      ADD CONSTRAINT "OrganizationSettings_organizationId_fkey"
      FOREIGN KEY ("organizationId")
      REFERENCES "Organization"("id")
      ON UPDATE CASCADE
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationSettings_organizationId_key"
  ON "OrganizationSettings"("organizationId");
