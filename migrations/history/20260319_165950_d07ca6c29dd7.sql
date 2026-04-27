-- Mejora de performance para contador y listado de notificaciones por usuario
CREATE INDEX IF NOT EXISTS "Notification_recipient_status_createdAt_idx"
ON "Notification" ("recipientId", "status", "createdAt" DESC);
