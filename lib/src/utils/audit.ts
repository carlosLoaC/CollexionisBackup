/**
 * Audit Service - Logging de acciones importantes
 * Compartido entre web, mobile y services
 */

export interface AuditLog {
  action: string;
  userId?: string;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export const auditService = {
  /**
   * Log genérico
   */
  log: (payload: any) => {
    console.log('[AUDIT]', payload);
    // TODO: Enviar a servicio de auditoría si es necesario
  },

  /**
   * Log de acceso no autorizado
   */
  logUnauthorizedAccess: (path: string, reason?: string) => {
    console.warn('[AUDIT] Unauthorized access', { path, reason });
    // TODO: Enviar a servicio de auditoría
  },

  /**
   * Log de permiso denegado
   */
  logPermissionDenied: (path: string, reason?: string) => {
    console.warn('[AUDIT] Permission denied', { path, reason });
    // TODO: Enviar a servicio de auditoría
  },

  /**
   * Log de acción exitosa
   */
  logSuccess: (action: string, metadata?: Record<string, any>) => {
    console.log('[AUDIT] Success', { action, metadata });
    // TODO: Enviar a servicio de auditoría
  },

  /**
   * Log de error
   */
  logError: (action: string, error: Error, metadata?: Record<string, any>) => {
    console.error('[AUDIT] Error', { action, error: error.message, metadata });
    // TODO: Enviar a servicio de auditoría
  },
};
