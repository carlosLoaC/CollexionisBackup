-- Add 'Unclassified' value to OwnershipStatus enum.
-- Used to flag UserItem rows that need to be reclassified into a specific
-- ItemVersion after a new version is approved by governance for an Item.
-- Idempotent.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'OwnershipStatus' AND e.enumlabel = 'Unclassified'
  ) THEN
    ALTER TYPE "OwnershipStatus" ADD VALUE 'Unclassified' AFTER 'Active';
  END IF;
END $$;
