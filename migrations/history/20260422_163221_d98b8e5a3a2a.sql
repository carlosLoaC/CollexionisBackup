-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

CREATE TABLE IF NOT EXISTS "PioneerLead" (
  "id"                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "email"              TEXT NOT NULL,
  "whatsappPhone"      TEXT,
  "whatsappConsent"    BOOLEAN NOT NULL DEFAULT FALSE,
  "acceptedTerms"      BOOLEAN NOT NULL DEFAULT FALSE,
  "source"             TEXT,
  "locale"             TEXT,
  "countryCode"        CHAR(2),
  "ipHash"             TEXT,
  "userAgent"          TEXT,
  "convertedAt"        TIMESTAMP(3),
  "convertedProfileId" TEXT,
  "invitedAt"          TIMESTAMP(3),
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "PioneerLead_email_key" ON "PioneerLead" ("email");
CREATE INDEX IF NOT EXISTS "PioneerLead_whatsappConsent_createdAt_idx" ON "PioneerLead" ("whatsappConsent", "createdAt");
