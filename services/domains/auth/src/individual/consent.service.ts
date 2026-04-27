/**
 * Consent Service - GDPR Art. 7 Compliance
 * Manages user consent for Terms, Privacy, Marketing, Cookies
 * Audit trail for all consent changes
 */

import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditLoggingService } from '../audit-logging.service';
import { emitAuthEvent } from '@collexionis/lib/utils';
import { sanitizeAuditLogEntry } from '@collexionis/lib/utils';

export type ConsentType = 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';

export interface ConsentRequest {
  consentType: ConsentType;
  given: boolean;
  ipAddress?: string;
  userAgent?: string;
}

export interface ConsentHistoryEntry {
  consentType: ConsentType;
  given: boolean;
  givenAt?: Date;
  revokedAt?: Date;
  version?: string;
}

@Injectable()
export class ConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogging: AuditLoggingService,
  ) {}

  /**
   * Record consent (Ingeniero Nazi standards: absolute traceability)
   * GDPR Art. 7: Consent must be freely given, specific, informed, unambiguous
   */
  async recordConsent(
    authUserId: string,
    consentType: ConsentType,
    given: boolean,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    if (!authUserId || !consentType) {
      throw new BadRequestException('authUserId and consentType are required');
    }

    // Validate consent type
    const validTypes: ConsentType[] = ['TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'];
    if (!validTypes.includes(consentType)) {
      throw new BadRequestException(`Invalid consentType: ${consentType}`);
    }

    // Get existing consent record
    const existing = await this.prisma.userConsent.findUnique({
      where: {
        authUserId_consentType: {
          authUserId,
          consentType,
        },
      },
    });

    // Update or create
    const updated = await this.prisma.userConsent.upsert({
      where: {
        authUserId_consentType: {
          authUserId,
          consentType,
        },
      },
      update: {
        given,
        [given ? 'givenAt' : 'revokedAt']: new Date(),
        updatedAt: new Date(),
      },
      create: {
        authUserId,
        consentType,
        given,
        givenAt: given ? new Date() : null,
        revokedAt: !given ? new Date() : null,
        version: '1.0',
        ipAddress,
        userAgent,
      },
    });

    // Audit consent change
    await this.auditLogging.logAction({
      authUserId,
      action: `consent_${given ? 'given' : 'revoked'}`,
      entity: 'UserConsent',
      entityId: updated.id,
      severity: 'HIGH', // Zenlike Audit sensitivity
      reason: consentType,
      result: 'SUCCESS',
      ipAddress,
      userAgent,
      metadata: {
        consentType,
        version: updated.version,
      },
    });

    // Log in ConsentAudit table
    await this.prisma.consentAudit.create({
      data: {
        userConsentId: updated.id,
        action: given ? 'GIVEN' : 'REVOKED',
        ipAddress,
        timestamp: new Date(),
        metadata: {
          ipAddress,
          userAgent,
        },
      },
    });

    // Emit event for analytics
    await emitAuthEvent('consent_given', {
      authUserId,
      source: 'system',
      successIndicator: true,
      dataClassification: 'confidential',
      gdprCategories: ['consent_data'],
    });
  }

  /**
   * Get all consents for user
   */
  async getConsents(authUserId: string): Promise<ConsentHistoryEntry[]> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const consents = await this.prisma.userConsent.findMany({
      where: { authUserId },
      orderBy: { updatedAt: 'desc' },
    });

    if (!consents || consents.length === 0) {
      throw new NotFoundException(`No consents found for user ${authUserId}`);
    }

    return consents.map(c => ({
      consentType: c.consentType as ConsentType,
      given: c.given,
      givenAt: c.givenAt || undefined,
      revokedAt: c.revokedAt || undefined,
      version: c.version || undefined,
    }));
  }

  /**
   * Get audit trail for specific consent type
   */
  async getConsentAuditTrail(
    authUserId: string,
    consentType: ConsentType,
  ): Promise<any[]> {
    if (!authUserId || !consentType) {
      throw new BadRequestException('authUserId and consentType are required');
    }

    const userConsent = await this.prisma.userConsent.findUnique({
      where: {
        authUserId_consentType: {
          authUserId,
          consentType,
        },
      },
    });

    if (!userConsent) {
      return [];
    }

    const auditEntries = await this.prisma.consentAudit.findMany({
      where: { userConsentId: userConsent.id },
      orderBy: { timestamp: 'desc' },
      take: 100, // Last 100 changes
    });

    return auditEntries.map(a => ({
      action: a.action,
      timestamp: a.timestamp,
      ipHash: a.ipHash,
      metadata: a.metadata,
    }));
  }

  /**
   * Verify all required consents are given (GDPR mandatory)
   * Returns true only if TERMS and PRIVACY are both accepted
   */
  async hasRequiredConsents(authUserId: string): Promise<boolean> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const [terms, privacy] = await Promise.all([
      this.prisma.userConsent.findUnique({
        where: {
          authUserId_consentType: {
            authUserId,
            consentType: 'TERMS',
          },
        },
      }),
      this.prisma.userConsent.findUnique({
        where: {
          authUserId_consentType: {
            authUserId,
            consentType: 'PRIVACY',
          },
        },
      }),
    ]);

    return (terms?.given ?? false) && (privacy?.given ?? false);
  }

  /**
   * Export all consents for GDPR data export
   */
  async exportConsentsForGDPR(authUserId: string): Promise<any> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const consents = await this.prisma.userConsent.findMany({
      where: { authUserId },
    });

    const consentWithAudit = await Promise.all(
      consents.map(async c => ({
        consentType: c.consentType,
        given: c.given,
        givenAt: c.givenAt,
        revokedAt: c.revokedAt,
        version: c.version,
        auditTrail: await this.prisma.consentAudit.findMany({
          where: { userConsentId: c.id },
          orderBy: { timestamp: 'desc' },
        }),
      })),
    );

    return {
      authUserId: authUserId, // Hash in export endpoint
      allConsents: consentWithAudit,
      exportedAt: new Date().toISOString(),
    };
  }
}
