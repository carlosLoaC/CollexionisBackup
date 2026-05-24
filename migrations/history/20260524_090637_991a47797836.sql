-- Escribe aquí SQL directo para aplicar en la base compartida.
-- Ejecuta: pnpm migration
-- Este archivo se limpia automáticamente al terminar con éxito.

ALTER TABLE "Wishlist"
	ADD COLUMN "AdvisorConsumptionLedgerId" TEXT;

ALTER TABLE "Wishlist"
	ADD COLUMN "AgentConsumptionLedgerId" TEXT;
