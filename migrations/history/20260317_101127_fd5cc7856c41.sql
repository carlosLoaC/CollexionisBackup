-- SQL de migracion manual (ejecutado por onom/pnpm migration)
-- Objetivo:
-- 1) Estandarizar IDs de usuario de negocio a Actor.id en todas las tablas relevantes.
-- 2) Asegurar FKs hacia Actor para columnas tipo *UserId (sin renombrar columnas fisicas por compatibilidad).
-- 3) Romper union destructiva entre usuario y plantillas (Collection, Item, ItemVersion)
--    usando ON DELETE SET NULL para suggestedBy/approvedBy.

-- ==========================================================
-- Helpers
-- ==========================================================

CREATE OR REPLACE FUNCTION public._drop_single_column_fks(p_table text, p_column text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_constraint text;
BEGIN
  IF to_regclass(format('%I', p_table)) IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = p_table
      AND column_name = p_column
  ) THEN
    RETURN;
  END IF;

  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f'
      AND n.nspname = current_schema()
      AND t.relname = p_table
      AND array_length(c.conkey, 1) = 1
      AND a.attname = p_column
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', p_table, v_constraint);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public._normalize_actor_id_column(p_table text, p_column text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('%I', p_table)) IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = p_table
      AND column_name = p_column
  ) THEN
    RETURN;
  END IF;

  -- Caso 1: ya viene como Profile.id, mapear a Actor.id
  EXECUTE format(
    'UPDATE %I t
       SET %I = a.id
      FROM "Actor" a
     WHERE t.%I::text = a."profileId"::text
       AND t.%I IS DISTINCT FROM a.id',
    p_table, p_column, p_column, p_column
  );

  -- Caso 2: viene como authUserId directamente en Actor
  EXECUTE format(
    'UPDATE %I t
       SET %I = a.id
      FROM "Actor" a
     WHERE t.%I::text = a."authUserId"::text
       AND t.%I IS DISTINCT FROM a.id',
    p_table, p_column, p_column, p_column
  );

  -- Caso 3: viene como Profile.authUserId
  EXECUTE format(
    'UPDATE %I t
       SET %I = a.id
      FROM "Profile" p
      JOIN "Actor" a ON a."profileId" = p.id
     WHERE t.%I::text = p."authUserId"::text
       AND t.%I IS DISTINCT FROM a.id',
    p_table, p_column, p_column, p_column
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._ensure_actor_fk(
  p_table text,
  p_column text,
  p_constraint_name text,
  p_on_delete text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('%I', p_table)) IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = p_table
      AND column_name = p_column
  ) THEN
    RETURN;
  END IF;

  PERFORM public._drop_single_column_fks(p_table, p_column);
  BEGIN
    EXECUTE format(
      'ALTER TABLE %I
         ADD CONSTRAINT %I
         FOREIGN KEY (%I)
         REFERENCES "Actor"("id")
         ON UPDATE CASCADE
         ON DELETE %s',
      p_table, p_constraint_name, p_column, p_on_delete
    );
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'Skipping FK % on %.% due to orphan legacy values', p_constraint_name, p_table, p_column;
  END;
END;
$$;

-- ==========================================================
-- 1) Normalizar datos legacy -> Actor.id
-- ==========================================================

SELECT public._normalize_actor_id_column('UserCollection', 'UserId');
SELECT public._normalize_actor_id_column('UserItem', 'UserId');
SELECT public._normalize_actor_id_column('UserItemVersion', 'UserId');
SELECT public._normalize_actor_id_column('WishlistItem', 'UserId');
SELECT public._normalize_actor_id_column('Reputation', 'UserId');

SELECT public._normalize_actor_id_column('TradingOffer', 'FromUserId');
SELECT public._normalize_actor_id_column('TradingOffer', 'ToUserId');
SELECT public._normalize_actor_id_column('TradingTransaction', 'InitiatorUserId');
SELECT public._normalize_actor_id_column('TradingTransaction', 'CounterpartyUserId');
SELECT public._normalize_actor_id_column('TradingTransfer', 'FromUserId');
SELECT public._normalize_actor_id_column('TradingTransfer', 'ToUserId');
SELECT public._normalize_actor_id_column('TradingDispute', 'OpenedByUserId');
SELECT public._normalize_actor_id_column('TradingDispute', 'ResolvedByUserId');
SELECT public._normalize_actor_id_column('TradingGift', 'FromUserId');
SELECT public._normalize_actor_id_column('TradingGift', 'ToUserId');
SELECT public._normalize_actor_id_column('Review', 'FromUserId');
SELECT public._normalize_actor_id_column('Review', 'ToUserId');
SELECT public._normalize_actor_id_column('Friendship', 'FromUserId');
SELECT public._normalize_actor_id_column('Friendship', 'ToUserId');

-- ==========================================================
-- 2) Forzar integridad: *UserId -> Actor(id)
-- ==========================================================

SELECT public._ensure_actor_fk('UserCollection', 'UserId', 'UserCollection_UserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('UserItem', 'UserId', 'UserItem_UserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('UserItemVersion', 'UserId', 'UserItemVersion_UserId_fkey', 'RESTRICT');

SELECT public._ensure_actor_fk('WishlistItem', 'UserId', 'WishlistItem_UserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('Reputation', 'UserId', 'Reputation_UserId_fkey', 'RESTRICT');

SELECT public._ensure_actor_fk('TradingOffer', 'FromUserId', 'TradingOffer_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingOffer', 'ToUserId', 'TradingOffer_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingTransaction', 'InitiatorUserId', 'TradingTransaction_InitiatorUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingTransaction', 'CounterpartyUserId', 'TradingTransaction_CounterpartyUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingTransfer', 'FromUserId', 'TradingTransfer_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingTransfer', 'ToUserId', 'TradingTransfer_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingDispute', 'OpenedByUserId', 'TradingDispute_OpenedByUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingDispute', 'ResolvedByUserId', 'TradingDispute_ResolvedByUserId_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('TradingGift', 'FromUserId', 'TradingGift_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('TradingGift', 'ToUserId', 'TradingGift_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('Review', 'FromUserId', 'Review_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('Review', 'ToUserId', 'Review_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('Friendship', 'FromUserId', 'Friendship_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk('Friendship', 'ToUserId', 'Friendship_ToUserId_fkey', 'RESTRICT');

-- ==========================================================
-- 3) Plantillas no deben borrarse al eliminar usuario
--    (Collection/Item/ItemVersion suggestedBy + approvedBy)
-- ==========================================================

ALTER TABLE "Collection"
  ALTER COLUMN "suggestedBy" DROP NOT NULL,
  ALTER COLUMN "approvedBy" DROP NOT NULL;

ALTER TABLE "Item"
  ALTER COLUMN "suggestedBy" DROP NOT NULL,
  ALTER COLUMN "approvedBy" DROP NOT NULL;

ALTER TABLE "ItemVersion"
  ALTER COLUMN "suggestedBy" DROP NOT NULL,
  ALTER COLUMN "approvedBy" DROP NOT NULL;

SELECT public._ensure_actor_fk('Collection', 'suggestedBy', 'Collection_suggestedBy_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('Collection', 'approvedBy', 'Collection_approvedBy_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('Item', 'suggestedBy', 'Item_suggestedBy_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('Item', 'approvedBy', 'Item_approvedBy_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('ItemVersion', 'suggestedBy', 'ItemVersion_suggestedBy_fkey', 'SET NULL');
SELECT public._ensure_actor_fk('ItemVersion', 'approvedBy', 'ItemVersion_approvedBy_fkey', 'SET NULL');

-- Limpieza de helpers temporales
DROP FUNCTION IF EXISTS public._ensure_actor_fk(text, text, text, text);
DROP FUNCTION IF EXISTS public._normalize_actor_id_column(text, text);
DROP FUNCTION IF EXISTS public._drop_single_column_fks(text, text);
