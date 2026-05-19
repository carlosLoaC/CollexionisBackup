-- ============================================================================
-- Phase A — Cleanup: drop dead model ClanChestItem
-- 2026-05-06
--
-- Audit confirmed zero references in services/, web/, mobile/, lib/contracts/.
-- Only present in Prisma schema (relation in Clan + standalone model).
-- ============================================================================
DROP TABLE IF EXISTS "ClanChestItem" CASCADE;
