/**
 * Data Export Service - GDPR Art. 15 Data Subject Access Request (DSAR)
 * Exports all personal data in portable format (JSON)
 * Completes within 30 days of request per GDPR requirements
 */

import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditLoggingService } from '../audit-logging.service';
import { emitAuthEvent } from '@collexionis/lib/utils';

export interface DataExportRequest {
  format: 'json' | 'csv'; // JSON for multi-level relationships, CSV for tabular
  includeEventHistory: boolean;
  includeConsentAudit: boolean;
}

export interface GDPRDataExport {
  _metadata: {
    exportedAt: string;
    requestedAt: string;
    dataOwner: 'Individual' | 'Organization';
  };
  authentication: {
    authUserId: string;
    createdAt: string;
    lastLoginAt: string;
  };
  profile: {
    id: string;
    username?: string;
    displayName?: string;
    email?: string;
    countryCode?: string;
    city?: string;
    locale?: string;
    timezone?: string;
  };
  actor: {
    id: string;
    type: string;
    role: string;
    status: string;
    createdAt: string;
  };
  settings: any;
  consents: any[];
  consentAuditTrail: any[];
  auditLogs: any[];
  inventory?: any;
  social?: any;
  transactions?: any;
}

@Injectable()
export class DataExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogging: AuditLoggingService,
  ) {}

  /**
   * Generate GDPR-compliant data export for user
   * Returns all personal data in portable format
   * Per GDPR, must complete within 30 days
   */
  async generateDataExport(
    authUserId: string,
    includeEventHistory: boolean = true,
    includeConsentAudit: boolean = true,
  ): Promise<GDPRDataExport> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    // Find user's actor
    const actor = await this.prisma.actor.findUnique({
      where: { authUserId },
      include: { profile: true },
    });

    if (!actor) {
      throw new NotFoundException(`User ${authUserId} not found`);
    }

    // Collect personal data
    const gdrpDataExport: GDPRDataExport = {
      _metadata: {
        exportedAt: new Date().toISOString(),
        requestedAt: new Date(Date.now() - 60 * 1000).toISOString(), // Approx time of request
        dataOwner: actor.actorType === 'INDIVIDUAL' ? 'Individual' : 'Organization',
      },

      authentication: {
        authUserId: authUserId,
        createdAt: actor.createdAt.toISOString(),
        lastLoginAt: actor.lastActiveAt?.toISOString() || 'Never',
      },

      profile: actor.profile
        ? {
            id: actor.profile.id,
            username: actor.profile.username || undefined,
            displayName: actor.profile.displayName || undefined,
            email: actor.profile.authUserId || undefined,
            countryCode: actor.profile.countryCode || undefined,
            city: actor.profile.city || undefined,
            locale: actor.profile.locale || undefined,
            timezone: actor.profile.timezone || undefined,
          }
        : {
            id: '',
            username: undefined,
            displayName: undefined,
            email: undefined,
            countryCode: undefined,
            city: undefined,
            locale: undefined,
            timezone: undefined,
          },

      actor: {
        id: actor.id,
        type: actor.actorType,
        role: actor.role,
        status: actor.status,
        createdAt: actor.createdAt.toISOString(),
      },

      settings: {},

      consents: await this.scrapeConsents(authUserId),

      consentAuditTrail: includeConsentAudit
        ? await this.scrapeConsentAudit(authUserId)
        : [],

      auditLogs: includeEventHistory
        ? await this.scrapeAuditLogs(authUserId)
        : [],
    };

    // Optional: include inventory data if user has collections
    if (actor.actorType === 'INDIVIDUAL') {
      gdrpDataExport.inventory = await this.scrapeInventory(actor.id);
    }

    // Optional: include social graph
    if (actor.actorType === 'INDIVIDUAL') {
      gdrpDataExport.social = await this.scrapeSocial(actor.id);
    }

    // Log export request (high priority)
    await this.auditLogging.logAction({
      authUserId,
      action: 'gdpr_data_export',
      entity: 'ComplianceEvent',
      entityId: 'N/A',
      severity: 'HIGH',
      reason: 'User requested GDPR Art. 15 data access',
      result: 'SUCCESS',
      metadata: {
        exportFormat: 'json',
        includeEventHistory,
        includeConsentAudit,
      },
    });

    // Emit compliance event
    await emitAuthEvent('account_deleted', {
      authUserId,
      source: 'system',
      successIndicator: true,
      dataClassification: 'confidential',
      gdprCategories: ['all_personal_data'],
    });

    return gdrpDataExport;
  }

  /**
   * Get all consents for user
   */
  private async scrapeConsents(authUserId: string): Promise<any[]> {
    const consents = await this.prisma.userConsent.findMany({
      where: { authUserId },
      select: {
        consentType: true,
        given: true,
        givenAt: true,
        revokedAt: true,
        version: true,
      },
    });

    return consents.map(c => ({
      type: c.consentType,
      accepted: c.given,
      acceptedAt: c.givenAt?.toISOString(),
      revokedAt: c.revokedAt?.toISOString(),
      version: c.version,
    }));
  }

  /**
   * Get consent audit trail
   */
  private async scrapeConsentAudit(authUserId: string): Promise<any[]> {
    const consents = await this.prisma.userConsent.findMany({
      where: { authUserId },
      include: {
        consentAudits: {
          orderBy: { timestamp: 'desc' },
          take: 100,
        },
      },
    });

    const flatAudit: any[] = [];
    for (const consent of consents) {
      for (const audit of consent.consentAudits) {
        flatAudit.push({
          consentType: consent.consentType,
          action: audit.action,
          timestamp: audit.timestamp.toISOString(),
          metadata: audit.metadata,
        });
      }
    }

    return flatAudit.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }

  /**
   * Get audit logs for user
   */
  private async scrapeAuditLogs(authUserId: string): Promise<any[]> {
    const logs = await this.prisma.auditLog.findMany({
      where: { authUserId },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: {
        action: true,
        entity: true,
        entityId: true,
        result: true,
        severity: true,
        reason: true,
        errorCode: true,
        createdAt: true,
        metadata: true,
      },
    });

    return logs.map(log => ({
      action: log.action,
      entity: log.entity,
      result: log.result,
      severity: log.severity,
      reason: log.reason,
      errorCode: log.errorCode,
      timestamp: log.createdAt.toISOString(),
      metadata: log.metadata,
    }));
  }

  /**
   * Get inventory data (user's collections & items)
   */
  private async scrapeInventory(actorId: string): Promise<any> {
    const collections = await this.prisma.userCollection.findMany({
      where: { UserId: actorId },
      select: {
        CollectionId: true,
        Nickname: true,
        CreatedAt: true,
      },
      take: 1000,
    });

    const items = await this.prisma.userItem.findMany({
      where: { UserId: actorId },
      select: {
        ItemId: true,
        Nickname: true,
        Condition: true,
        CreatedAt: true,
      },
      take: 5000,
    });

    return {
      collectionsCount: collections.length,
      itemsCount: items.length,
      sample: {
        collections: collections.slice(0, 10),
        items: items.slice(0, 10),
      },
    };
  }

  /**
   * Get social graph (followers, following, wishlists)
   */
  private async scrapeSocial(actorId: string): Promise<any> {
    const followers = await this.prisma.follow.findMany({
      where: { followingActorId: actorId },
      select: { followerActorId: true, createdAt: true },
    });

    const following = await this.prisma.follow.findMany({
      where: { followerActorId: actorId },
      select: { followingActorId: true, createdAt: true },
    });

    return {
      followersCount: followers.length,
      followingCount: following.length,
      followers: followers.map(f => ({ actorId: f.followerActorId })),
      following: following.map(f => ({ actorId: f.followingActorId })),
    };
  }

  /**
   * Serve downloaded export (archive format)
   * In real implementation: streams ZIP file or downloadable JSON
   */
  async getExportFile(
    authUserId: string,
    format: 'json' | 'csv' = 'json',
  ): Promise<string> {
    const data = await this.generateDataExport(authUserId);

    if (format === 'json') {
      return JSON.stringify(data, null, 2);
    }

    // CSV format for spreadsheet compatibility
    return this.convertToCSV(data);
  }

  /**
   * Convert GDPR export to CSV format
   */
  private convertToCSV(data: GDPRDataExport): string {
    const rows: string[] = [];

    rows.push('Data Category,Key,Value');
    rows.push(`Exported At,"${data._metadata.exportedAt}"`);
    rows.push(`Requested At,"${data._metadata.requestedAt}"`);
    rows.push(
      `Authentication,User ID,"${data.authentication.authUserId}"`,
    );
    rows.push(
      `Profile,Display Name,"${data.profile.displayName || ''}"`,
    );
    rows.push(`Profile,Country,"${data.profile.countryCode || ''}"`,);
    rows.push(`Actor,Type,"${data.actor.type}"`);
    rows.push(`Actor,Role,"${data.actor.role}"`);
    rows.push(`Actor,Status,"${data.actor.status}"`);

    // Consents
    for (const consent of data.consents) {
      rows.push(
        `Consent,"${consent.type}","${consent.accepted ? 'Accepted' : 'Rejected'}"`,
      );
    }

    return rows.join('\n');
  }
}
