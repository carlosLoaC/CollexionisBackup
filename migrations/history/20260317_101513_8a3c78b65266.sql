-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

-- ==========================================================
-- Trading orphan cleanup + strict Actor FKs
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

CREATE OR REPLACE FUNCTION public._ensure_actor_fk_strict(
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
	EXECUTE format(
		'ALTER TABLE %I
			 ADD CONSTRAINT %I
			 FOREIGN KEY (%I)
			 REFERENCES "Actor"("id")
			 ON UPDATE CASCADE
			 ON DELETE %s',
		p_table, p_constraint_name, p_column, p_on_delete
	);
END;
$$;

-- ==========================================================
-- 1) Cleanup orphan references in trading/social tables
-- ==========================================================

-- Offers first: deleting these will normally cascade to transactions/disputes/transfers via OfferId -> TransactionId chains.
WITH deleted AS (
	DELETE FROM "TradingOffer" t
	WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."FromUserId")
		 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ToUserId")
	RETURNING 1
)
SELECT 'TradingOffer deleted', count(*) FROM deleted;

WITH deleted AS (
	DELETE FROM "TradingTransaction" t
	WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."InitiatorUserId")
		 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."CounterpartyUserId")
	RETURNING 1
)
SELECT 'TradingTransaction deleted', count(*) FROM deleted;

WITH deleted AS (
	DELETE FROM "TradingTransfer" t
	WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."FromUserId")
		 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ToUserId")
	RETURNING 1
)
SELECT 'TradingTransfer deleted', count(*) FROM deleted;

WITH deleted AS (
	DELETE FROM "TradingDispute" t
	WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."OpenedByUserId")
	RETURNING 1
)
SELECT 'TradingDispute deleted', count(*) FROM deleted;

WITH updated AS (
	UPDATE "TradingDispute" t
	SET "ResolvedByUserId" = NULL
	WHERE t."ResolvedByUserId" IS NOT NULL
		AND NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ResolvedByUserId")
	RETURNING 1
)
SELECT 'TradingDispute resolvedBy nullified', count(*) FROM updated;

DO $$
DECLARE v_deleted bigint := 0;
BEGIN
	IF to_regclass('"TradingGift"') IS NOT NULL THEN
		DELETE FROM "TradingGift" t
		WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."FromUserId")
			 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ToUserId");
		GET DIAGNOSTICS v_deleted = ROW_COUNT;
	END IF;
	RAISE NOTICE 'TradingGift deleted: %', v_deleted;
END $$;

DO $$
DECLARE v_deleted bigint := 0;
BEGIN
	IF to_regclass('"Review"') IS NOT NULL THEN
		DELETE FROM "Review" t
		WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."FromUserId")
			 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ToUserId");
		GET DIAGNOSTICS v_deleted = ROW_COUNT;
	END IF;
	RAISE NOTICE 'Review deleted: %', v_deleted;
END $$;

DO $$
DECLARE v_deleted bigint := 0;
BEGIN
	IF to_regclass('"Friendship"') IS NOT NULL THEN
		DELETE FROM "Friendship" t
		WHERE NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."FromUserId")
			 OR NOT EXISTS (SELECT 1 FROM "Actor" a WHERE a.id = t."ToUserId");
		GET DIAGNOSTICS v_deleted = ROW_COUNT;
	END IF;
	RAISE NOTICE 'Friendship deleted: %', v_deleted;
END $$;

-- ==========================================================
-- 2) Strict foreign keys to Actor
-- ==========================================================

SELECT public._ensure_actor_fk_strict('TradingOffer', 'FromUserId', 'TradingOffer_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingOffer', 'ToUserId', 'TradingOffer_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingTransaction', 'InitiatorUserId', 'TradingTransaction_InitiatorUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingTransaction', 'CounterpartyUserId', 'TradingTransaction_CounterpartyUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingTransfer', 'FromUserId', 'TradingTransfer_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingTransfer', 'ToUserId', 'TradingTransfer_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingDispute', 'OpenedByUserId', 'TradingDispute_OpenedByUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingDispute', 'ResolvedByUserId', 'TradingDispute_ResolvedByUserId_fkey', 'SET NULL');
SELECT public._ensure_actor_fk_strict('TradingGift', 'FromUserId', 'TradingGift_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('TradingGift', 'ToUserId', 'TradingGift_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('Review', 'FromUserId', 'Review_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('Review', 'ToUserId', 'Review_ToUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('Friendship', 'FromUserId', 'Friendship_FromUserId_fkey', 'RESTRICT');
SELECT public._ensure_actor_fk_strict('Friendship', 'ToUserId', 'Friendship_ToUserId_fkey', 'RESTRICT');

DROP FUNCTION IF EXISTS public._ensure_actor_fk_strict(text, text, text, text);
DROP FUNCTION IF EXISTS public._drop_single_column_fks(text, text);
