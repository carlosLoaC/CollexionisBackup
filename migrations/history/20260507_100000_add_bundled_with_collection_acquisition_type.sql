-- Migration: Add BundledWithCollection to AcquisitionType enum
-- Items acquired as part of a collection bundle have individual prices
-- derived via rarity-weighted distribution, not set manually.
ALTER TYPE "AcquisitionType" ADD VALUE IF NOT EXISTS 'BundledWithCollection';
