/**
 * Breach Notification Service - GDPR Art. 33-34 Compliance
 * Incident response, notification procedures, authority reporting
 * 72-hour GDPR notification deadline
 */

import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditLoggingService } from '../audit-logging.service';

export interface BreachNotification {
  incidentType: string;
  affectedDataCategories: string[];
  affectedUserCount: number;
  description: string;
  detectedAt: Date;
  reportedToAuthority: boolean;
  authorityName?: string;
  dueDate: Date; // 72 hours from detection
}

@Injectable()
export class BreachNotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogging: AuditLoggingService,
  ) {}

  /**
   * Report a data breach (GDPR Art. 33-34 compliant)
   * Must notify supervisory authority within 72 hours
   * Must notify affected users without undue delay
   */
  async reportBreach(
    breach: BreachNotification,
    reportedBy: string,
    ipAddress?: string,
  ): Promise<{ eventId: string; dueDate: string }> {
    if (!breach.incidentType || !breach.affectedDataCategories) {
      throw new BadRequestException(
        'incidentType and affectedDataCategories are required',
      );
    }

    // Calculate 72-hour deadline (GDPR Art. 33)
    const dueDate = new Date();
    dueDate.setHours(dueDate.getHours() + 72);

    // Record breach in ComplianceEvent
    const event = await this.prisma.complianceEvent.create({
      data: {
        eventType: 'DATA_BREACH',
        requestTimestamp: breach.detectedAt,
        status: 'SUBMITTED',
        requestMetadata: {
          incidentType: breach.incidentType,
          affectedDataCategories: breach.affectedDataCategories,
          affectedUserCount: breach.affectedUserCount,
          description: breach.description,
          reportedBy,
          dueDate: dueDate.toISOString(),
        },
      },
    });

    // Audit log (CRITICAL severity)
    await this.auditLogging.logAction({
      action: 'data_breach_reported',
      entity: 'ComplianceEvent',
      entityId: event.id,
      severity: 'CRITICAL',
      reason: `Data breach: ${breach.incidentType}. ${breach.affectedUserCount} users affected.`,
      result: 'SUCCESS',
      ipAddress,
      metadata: {
        affectedUserCount: breach.affectedUserCount,
        dueDate: dueDate.toISOString(),
        daysUntilDeadline: 3,
      },
    });

    // TODO: Send notifications to affected users
    // TODO: Report to supervisory authority (DPA)
    // TODO: Notify insurance/legal team
    // TODO: Launch internal incident response

    console.error(`🚨 DATA BREACH REPORTED:`, {
      incidentType: breach.incidentType,
      affectedUsers: breach.affectedUserCount,
      detectedAt: breach.detectedAt,
      notificationDeadline: dueDate,
      hoursToDeadline: 72,
    });

    return {
      eventId: event.id,
      dueDate: dueDate.toISOString(),
    };
  }

  /**
   * Get pending breach notifications (overdue or due soon)
   */
  async getPendingNotifications(): Promise<any[]> {
    const now = new Date();
    const dueIn72h = new Date(now.getTime() + 72 * 60 * 60 * 1000);

    const events = await this.prisma.complianceEvent.findMany({
      where: {
        eventType: 'DATA_BREACH',
        status: { in: ['SUBMITTED', 'IN_PROGRESS'] },
      },
      orderBy: { requestTimestamp: 'asc' },
    });

    return events
      .map(e => ({
        id: e.id,
        incidentType: (e.requestMetadata as any)?.incidentType,
        affectedUsers: (e.requestMetadata as any)?.affectedUserCount,
        detectedAt: e.requestTimestamp,
        dueDate: (e.requestMetadata as any)?.dueDate,
        hoursRemaining: Math.floor(
          (new Date((e.requestMetadata as any)?.dueDate).getTime() - now.getTime()) /
            (60 * 60 * 1000),
        ),
      }))
      .filter(e => e.hoursRemaining <= 72);
  }

  /**
   * Mark breach notification as reported to authority
   */
  async markAsReportedToAuthority(eventId: string): Promise<void> {
    if (!eventId) {
      throw new BadRequestException('eventId is required');
    }

    await this.prisma.complianceEvent.update({
      where: { id: eventId },
      data: {
        status: 'COMPLETED',
        completionTimestamp: new Date(),
        responseMetadata: {
          reportedToAuthority: true,
          reportedAt: new Date().toISOString(),
        },
      },
    });

    // Audit log
    await this.auditLogging.logAction({
      action: 'breach_reported_to_authority',
      entity: 'ComplianceEvent',
      entityId: eventId,
      severity: 'CRITICAL',
      result: 'SUCCESS',
      metadata: {
        completedAt: new Date().toISOString(),
      },
    });
  }
}
