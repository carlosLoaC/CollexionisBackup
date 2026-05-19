-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- AuditLog: add columns that exist in the Prisma schema but were never migrated.
ALTER TABLE "AuditLog"
  ADD COLUMN IF NOT EXISTS "severity"       TEXT NOT NULL DEFAULT 'INFO',
  ADD COLUMN IF NOT EXISTS "result"         TEXT NOT NULL DEFAULT 'SUCCESS',
  ADD COLUMN IF NOT EXISTS "reason"         TEXT,
  ADD COLUMN IF NOT EXISTS "errorCode"      TEXT,
  ADD COLUMN IF NOT EXISTS "previousValue"  JSONB,
  ADD COLUMN IF NOT EXISTS "ipHash"         TEXT,
  ADD COLUMN IF NOT EXISTS "userAgent"      TEXT,
  ADD COLUMN IF NOT EXISTS "profileId"      TEXT;

-- Backfill any existing rows (noop if the column already existed).
UPDATE "AuditLog" SET "severity" = 'INFO'    WHERE "severity" IS NULL;
UPDATE "AuditLog" SET "result"   = 'SUCCESS' WHERE "result"   IS NULL;

-- Indexes declared in the schema.
CREATE INDEX IF NOT EXISTS "AuditLog_severity_idx" ON "AuditLog" ("severity");
CREATE INDEX IF NOT EXISTS "AuditLog_profileId_idx" ON "AuditLog" ("profileId");
