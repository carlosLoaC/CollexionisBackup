import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { BreachNotificationService } from '../admin/breach-notification.service';
import { PrismaService } from '../prisma.service';

@Injectable()
export class ComplianceAdminService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly breachNotificationService: BreachNotificationService,
  ) {}

  private extractBearerToken(authorization?: string): string {
    const trimmed = String(authorization || '').trim();
    const match = /^Bearer\s+(.+)$/i.exec(trimmed);
    const token = match?.[1]?.trim();
    if (!token) {
      throw new UnauthorizedException('Invalid internal authorization');
    }
    return token;
  }

  validateInternalAuthorization(authorization?: string) {
    const expected = this.configService.get<string>('SYSTEM_API_KEY');
    if (!expected) {
      throw new UnauthorizedException('Invalid internal authorization');
    }

    const token = this.extractBearerToken(authorization);

    const expectedBuffer = Buffer.from(expected);
    const providedBuffer = Buffer.from(token);

    if (
      expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      throw new UnauthorizedException('Invalid internal authorization');
    }
  }

  async getAdminComplianceOverview() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const consentStats = await this.getAdminConsentStats();

    const [lastAuditLogCount, criticalAlerts, pendingDeletions, failedLogins24h, dataExportRequestsPending] = await Promise.all([
      this.prisma.auditLog.count({ where: { createdAt: { gte: since24h } } }),
      this.prisma.auditLog.count({ where: { createdAt: { gte: since24h }, severity: 'CRITICAL' } }),
      this.prisma.accountDeletionRequest.count({ where: { status: { in: ['PENDING', 'SCHEDULED'] } } }),
      this.prisma.loginAttempt.count({ where: { attemptedAt: { gte: since24h }, success: false } }),
      this.prisma.complianceEvent.count({ where: { eventType: 'DATA_EXPORT_REQUEST', status: { in: ['SUBMITTED', 'IN_PROGRESS'] } } }),
    ]);

    return {
      lastAuditLogCount,
      criticalAlerts,
      pendingDeletions,
      nonConsentedUsers: consentStats.nonConsented,
      failedLogins24h,
      dataExportRequestsPending,
    };
  }

  async getAdminConsentStats() {
    const [totalUsers, consentRows] = await Promise.all([
      this.prisma.actor.count({ where: { authUserId: { not: null } } }),
      this.prisma.userConsent.findMany({
        select: {
          authUserId: true,
          consentType: true,
          given: true,
        },
      }),
    ]);

    const requiredTypes = ['TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'];
    const consentMap = new Map<string, Set<string>>();

    for (const row of consentRows) {
      if (!row.given) continue;
      const current = consentMap.get(row.authUserId) || new Set<string>();
      current.add(row.consentType);
      consentMap.set(row.authUserId, current);
    }

    let fullyConsented = 0;
    let partiallyConsented = 0;

    for (const givenTypes of consentMap.values()) {
      if (requiredTypes.every((type) => givenTypes.has(type))) {
        fullyConsented += 1;
      } else if (givenTypes.size > 0) {
        partiallyConsented += 1;
      }
    }

    return {
      totalUsers,
      fullyConsented,
      partiallyConsented,
      nonConsented: Math.max(0, totalUsers - fullyConsented - partiallyConsented),
    };
  }

  async getAdminUserConsents(authUserId: string) {
    const normalizedAuthUserId = String(authUserId || '').trim();
    if (!normalizedAuthUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const consentRecords = await this.prisma.userConsent.findMany({
      where: { authUserId: normalizedAuthUserId },
      include: {
        consentAudits: {
          orderBy: { timestamp: 'desc' },
          take: 100,
        },
      },
      orderBy: [{ consentType: 'asc' }],
    });

    const consents = consentRecords.map((record) => ({
      id: record.id,
      authUserId: record.authUserId,
      consentType: record.consentType,
      given: record.given,
      givenAt: record.givenAt?.toISOString() || null,
      revokedAt: record.revokedAt?.toISOString() || null,
      version: record.version || null,
      ipHash: record.ipHash || null,
      userAgent: record.userAgent || null,
    }));

    const auditTrail = consentRecords
      .flatMap((record) =>
        record.consentAudits.map((audit) => ({
          id: audit.id,
          consentType: record.consentType,
          action: audit.action,
          timestamp: audit.timestamp.toISOString(),
          ipHash: audit.ipHash || null,
          metadata: audit.metadata,
        })),
      )
      .sort((left, right) => right.timestamp.localeCompare(left.timestamp));

    return {
      authUserId: normalizedAuthUserId,
      consents,
      auditTrail,
    };
  }

  async getAdminAuditLogs(filters: {
    severity?: string;
    action?: string;
    from?: string;
    to?: string;
    limit?: string;
  }) {
    const where: Record<string, unknown> = {};
    if (filters.severity) where['severity'] = filters.severity.toUpperCase();
    if (filters.action) where['action'] = { contains: filters.action, mode: 'insensitive' };
    if (filters.from || filters.to) {
      const createdAt: { gte?: Date; lte?: Date } = {};
      if (filters.from) createdAt.gte = new Date(filters.from);
      if (filters.to) createdAt.lte = new Date(filters.to);
      where['createdAt'] = createdAt;
    }

    const take = Math.min(Number(filters.limit) || 100, 500);

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true,
          authUserId: true,
          action: true,
          entity: true,
          severity: true,
          ipHash: true,
          reason: true,
          result: true,
          errorCode: true,
          metadata: true,
          createdAt: true,
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      logs: logs.map((log) => ({
        ...log,
        timestamp: log.createdAt.toISOString(),
      })),
      total,
    };
  }

  async getAdminLoginAttempts(limit?: string) {
    const take = Math.min(Number(limit) || 50, 200);

    const attempts = await this.prisma.loginAttempt.findMany({
      orderBy: { attemptedAt: 'desc' },
      take,
      select: {
        id: true,
        authUserId: true,
        email: true,
        ipHash: true,
        success: true,
        failureReason: true,
        attemptedAt: true,
      },
    });

    return {
      attempts: attempts.map((attempt) => ({
        ...attempt,
        attemptedAt: attempt.attemptedAt.toISOString(),
      })),
    };
  }

  async getAdminLoginStats() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [totalLoginAttempts, failedAttempts] = await Promise.all([
      this.prisma.loginAttempt.count({ where: { attemptedAt: { gte: since24h } } }),
      this.prisma.loginAttempt.count({ where: { attemptedAt: { gte: since24h }, success: false } }),
    ]);

    const successfulAttempts = totalLoginAttempts - failedAttempts;
    const successRate = totalLoginAttempts > 0
      ? Math.round((successfulAttempts / totalLoginAttempts) * 100)
      : 100;

    return {
      totalLoginAttempts,
      failedAttempts,
      successRate,
      activeAlerts: 0,
      lockedAccounts: 0,
      bannedIPs: 0,
    };
  }

  async getAdminFraudAlerts(limit?: string) {
    const take = Math.min(Number(limit) || 20, 100);
    const cutoff = new Date(Date.now() - 60 * 60 * 1000);

    const securityLogs = await this.prisma.auditLog.findMany({
      where: {
        severity: { in: ['CRITICAL', 'HIGH'] },
        result: 'FAILURE',
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        action: true,
        severity: true,
        reason: true,
        ipHash: true,
        authUserId: true,
        createdAt: true,
        metadata: true,
      },
    });

    const alerts = securityLogs.map((log) => {
      const meta = log.metadata && typeof log.metadata === 'object' ? log.metadata as Record<string, unknown> : {};
      const email = typeof meta['email'] === 'string' ? meta['email'] : '-';
      return {
        id: log.id,
        type: log.severity === 'CRITICAL' ? 'BREACH_DETECTED' : 'SUSPICIOUS_PATTERN',
        email,
        ipHashPrefix: log.ipHash ? String(log.ipHash).substring(0, 8) : '--------',
        severity: log.severity as 'CRITICAL' | 'HIGH',
        message: log.reason || log.action || 'Security event detected',
        detectedAt: log.createdAt.toISOString(),
        resolved: log.createdAt < cutoff,
      };
    });

    return { alerts };
  }

  async getAdminDeletionRequests() {
    const now = new Date();

    const [requests, total, pending, scheduled, completed, cancelled] = await Promise.all([
      this.prisma.accountDeletionRequest.findMany({
        orderBy: { requestedAt: 'desc' },
        take: 100,
        select: {
          id: true,
          authUserId: true,
          actorId: true,
          requestedAt: true,
          status: true,
          gracePeriodEnd: true,
          deletedAt: true,
          deletionReason: true,
          cancelUntil: true,
        },
      }),
      this.prisma.accountDeletionRequest.count(),
      this.prisma.accountDeletionRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.accountDeletionRequest.count({ where: { status: 'SCHEDULED' } }),
      this.prisma.accountDeletionRequest.count({ where: { status: 'COMPLETED' } }),
      this.prisma.accountDeletionRequest.count({ where: { status: 'CANCELLED' } }),
    ]);

    return {
      requests: requests.map((request) => {
        const gracePeriodEnd = request.gracePeriodEnd ? new Date(request.gracePeriodEnd) : null;
        const msRemaining = gracePeriodEnd ? Math.max(0, gracePeriodEnd.getTime() - now.getTime()) : 0;
        const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
        const canCancel = Boolean(request.cancelUntil && new Date(request.cancelUntil) > now && request.status === 'PENDING');
        return {
          id: request.id,
          authUserId: request.authUserId,
          actorId: request.actorId || null,
          requestedAt: request.requestedAt.toISOString(),
          status: request.status,
          gracePeriodEnd: gracePeriodEnd?.toISOString() || null,
          deletedAt: request.deletedAt?.toISOString() || null,
          deletionReason: request.deletionReason || null,
          canCancel,
          daysRemaining,
        };
      }),
      stats: { totalRequests: total, pending, scheduled, completed, cancelled },
    };
  }

  async reportBreach(
    dto: {
      incidentType: string;
      affectedDataCategories: string[];
      affectedUserCount: number;
      description: string;
      detectedAt: string | Date;
      reportedToAuthority?: boolean;
      authorityName?: string;
    },
    ipAddress?: string,
  ) {
    const detectedAt = dto.detectedAt instanceof Date ? dto.detectedAt : new Date(dto.detectedAt);
    if (Number.isNaN(detectedAt.getTime())) {
      throw new BadRequestException('detectedAt must be a valid date');
    }

    const result = await this.breachNotificationService.reportBreach(
      {
        incidentType: dto.incidentType,
        affectedDataCategories: dto.affectedDataCategories,
        affectedUserCount: dto.affectedUserCount,
        description: dto.description,
        detectedAt,
        reportedToAuthority: Boolean(dto.reportedToAuthority),
        authorityName: dto.authorityName,
        dueDate: new Date(detectedAt.getTime() + 72 * 60 * 60 * 1000),
      },
      'SYSTEM',
      ipAddress,
    );

    return {
      success: true,
      eventId: result.eventId,
      dueDate: result.dueDate,
      message: 'Breach event registered',
    };
  }

  async getPendingBreachNotifications() {
    const breaches = await this.breachNotificationService.getPendingNotifications();
    return {
      count: breaches.length,
      breaches,
    };
  }

  async markBreachAsReported(eventId: string) {
    await this.breachNotificationService.markAsReportedToAuthority(eventId);
    return {
      success: true,
      eventId,
      message: 'Breach marked as reported',
    };
  }
}

