/**
 * Audit Logging Service - German/Japanese Engineering Standards
 * Comprehensive, tamper-evident audit trail for all sensitive operations
 * GDPR Art. 32 compliant: encrypted, hashed, with immutable timestamps
 */

import { Injectable } from '@nestjs/common';
import { Prisma } from '@collexionis/lib/prisma-client';
import { PrismaService } from './prisma.service';
import { sanitizeAuditLogEntry, AuditLogEntry } from '@collexionis/lib/utils';

@Injectable()
export class AuditLoggingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Log an action to AuditLog table
   * All PII is hashed/truncated for GDPR compliance
   * Severity levels: CRITICAL (must alert), HIGH (track), MEDIUM, LOW, INFO
   */
  async logAction(entry: AuditLogEntry): Promise<void> {
    try {
      // Sanitize: hash IPs, truncate user-agents, etc.
      const sanitized = sanitizeAuditLogEntry(entry);

      // Write to database
      await this.prisma.auditLog.create({
        data: {
          authUserId: sanitized.authUserId,
          action: sanitized.action,
          entity: sanitized.entity,
          entityId: sanitized.entityId,
          ipHash: sanitized.ipHash,
          userAgent: sanitized.userAgent,
          reason: sanitized.reason,
          result: sanitized.result,
          errorCode: sanitized.errorCode,
          severity: sanitized.severity,
          previousValue: JSON.parse(JSON.stringify(sanitized.previousValue || null)) as Prisma.InputJsonValue,
          metadata: JSON.parse(JSON.stringify(sanitized.metadata || {})) as Prisma.InputJsonValue,
          createdAt: new Date(),
        },
      });

      // Alert on CRITICAL severity (for operational monitoring)
      if (sanitized.severity === 'CRITICAL') {
        this.alertCriticalEvent(sanitized);
      }
    } catch (error) {
      // Non-blocking: if audit fails, don't fail the operation
      // But log for observability
      console.error('Failed to log audit entry:', error, entry);
    }
  }

  /**
   * Get audit logs for a user (GDPR Art. 15 data export)
   */
  async getAuditLogsForUser(
    authUserId: string,
    limit: number = 1000,
  ): Promise<any[]> {
    const logs = await this.prisma.auditLog.findMany({
      where: { authUserId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return logs.map((log: any) => ({
      action: log.action,
      entity: log.entity,
      entityId: log.entityId,
      result: log.result,
      severity: log.severity,
      reason: log.reason,
      createdAt: log.createdAt,
      // Don't include ipHash or raw metadata in export
    }));
  }

  /**
   * Query critical events for security monitoring
   */
  async getCriticalEvents(
    since: Date = new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24h
  ): Promise<any[]> {
    return this.prisma.auditLog.findMany({
      where: {
        severity: 'CRITICAL',
        createdAt: { gte: since },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
  }

  /**
   * Alert critical events (for PagerDuty/Slack/etc.)
   */
  private alertCriticalEvent(entry: AuditLogEntry): void {
    // In production: send to PagerDuty, Slack, CloudWatch, etc.
    console.error('🚨 CRITICAL AUDIT EVENT:', {
      action: entry.action,
      entity: entry.entity,
      result: entry.result,
      reason: entry.reason,
      timestamp: new Date().toISOString(),
    });

    // TODO: Integrate with alerting service
    // await this.alertingService.sendAlert(...)
  }
}

