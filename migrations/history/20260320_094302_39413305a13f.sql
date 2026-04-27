-- SystemSetting table + seed de valores por defecto para governance, rareza y automatics
-- Ejecuta: pnpm migration

CREATE TABLE IF NOT EXISTS "SystemSetting" (
  "id"          TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
  "key"         TEXT        NOT NULL,
  "value"       TEXT        NOT NULL,
  "description" TEXT,
  "category"    TEXT,
  "updatedBy"   TEXT,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "SystemSetting_pkey"    PRIMARY KEY ("id"),
  CONSTRAINT "SystemSetting_key_key" UNIQUE ("key")
);

CREATE INDEX IF NOT EXISTS "SystemSetting_category_idx" ON "SystemSetting" ("category");
CREATE INDEX IF NOT EXISTS "SystemSetting_updatedAt_idx" ON "SystemSetting" ("updatedAt");

-- ─── Seed: valores por defecto ───────────────────────────────────────────────
INSERT INTO "SystemSetting" ("key", "value", "description", "category") VALUES
  -- Governance
  ('governance.vote_expiration_days',             '7',    'Días hasta que una votación expira automáticamente', 'governance'),
  ('governance.min_quorum_votes',                 '5',    'Número mínimo de votos para evaluar umbrales',       'governance'),
  ('governance.min_approval_threshold',           '0.60', 'Fracción de votos Yes requerida para aprobación',    'governance'),
  ('governance.min_rejection_threshold',          '0.40', 'Fracción de votos Yes por debajo de la cual se rechaza (con quórum)', 'governance'),
  ('governance.similarity_auto_approve_threshold','0.90', 'Puntuación de similitud para auto-aprobación (sin votación)', 'governance'),
  ('governance.similarity_publisher_review_threshold','0.70', 'Puntuación mínima para derivar a revisión editorial en vez de votación comunitaria', 'governance'),
  -- Rareza
  ('rarity.levels', '[
    {"enum":"COMMON",    "label":"Común",       "minPercentile":0,  "maxPercentile":60},
    {"enum":"UNCOMMON",  "label":"Poco común",  "minPercentile":60, "maxPercentile":80},
    {"enum":"RARE",      "label":"Raro",         "minPercentile":80, "maxPercentile":92},
    {"enum":"EPIC",      "label":"Épico",        "minPercentile":92, "maxPercentile":98},
    {"enum":"LEGENDARY", "label":"Legendario",   "minPercentile":98, "maxPercentile":100}
  ]', 'Definición de niveles de rareza: percentil de posesión entre usuarios', 'rarity'),
  ('rarity.recalculation_batch_size', '500', 'Ítems procesados por lote en el job nocturno de rareza', 'rarity'),
  -- Valores de mercado
  ('value.market_update_frequency_days', '1',   'Frecuencia en días del job de recálculo de valores de mercado', 'value'),
  ('value.outlier_iqr_multiplier',       '1.5', 'Multiplicador IQR para descartar outliers en cálculo de precio', 'value'),
  -- Automatics
  ('automatics.daily_job_hour_utc',      '4',   'Hora UTC en que se ejecutan los jobs nocturnos (0-23)', 'automatics'),
  ('automatics.cleanup_soft_delete_days','30',  'Días hasta que un registro con deletedAt se elimina permanentemente', 'automatics')
ON CONFLICT ("key") DO NOTHING;
