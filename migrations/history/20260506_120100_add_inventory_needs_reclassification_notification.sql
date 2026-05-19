-- Add 'INVENTORY_NEEDS_RECLASSIFICATION' value to NotificationType enum.
-- Emitted when a new ItemVersion is approved by governance for an Item that
-- has existing UserItem rows without an ItemVersionId — those owners must
-- reclassify their copies into the appropriate version.
-- Idempotent.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'NotificationType' AND e.enumlabel = 'INVENTORY_NEEDS_RECLASSIFICATION'
  ) THEN
    ALTER TYPE "NotificationType" ADD VALUE 'INVENTORY_NEEDS_RECLASSIFICATION';
  END IF;
END $$;
