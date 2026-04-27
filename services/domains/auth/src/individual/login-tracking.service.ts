/**
 * Login Tracking Service - Fraud Detection & Brute-Force Protection
 * Tracks failed login attempts per email and IP
 * GDPR compliant: uses hashed IPs, auto-purges after 30 days
 */

import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditLoggingService } from '../audit-logging.service';
import { hashIPAddress } from '@collexionis/lib/utils';

// Configuration (Ingeniero Nazi: strict standards)
const FAILED_ATTEMPT_LIMIT = 10; // Lock after 10 failures
const LOCKOUT_DURATION_HOURS = 24;
const ATTEMPT_WINDOW_MINUTES = 15;
const IP_TEMP_BAN_ATTEMPTS = 50; // Ban IP after 50 failures in 15 min

export interface LoginAttemptRecord {
  email: string;
  ipHash: string;
  success: boolean;
  failureReason?: string;
}

@Injectable()
export class LoginTrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogging: AuditLoggingService,
  ) {}

  /**
   * Record login attempt (success or failure)
   * Checks for brute-force patterns and locks accounts
   */
  async recordLoginAttempt(
    email: string,
    authUserId: string | null,
    ipAddress: string,
    success: boolean,
    failureReason?: string,
  ): Promise<void> {
    if (!email || !ipAddress) {
      throw new BadRequestException('email and ipAddress are required');
    }

    const ipHash = hashIPAddress(ipAddress);

    // Record attempt
    await this.prisma.loginAttempt.create({
      data: {
        authUserId: authUserId || undefined,
        email,
        ipHash,
        success,
        failureReason: failureReason || undefined,
        attemptedAt: new Date(),
      },
    });

    let shouldAlert = false;
    let alertReason = '';

    if (!success) {
      // Check if user is locked out
      const isLocked = await this.isUserLockedOut(email);
      if (isLocked) {
        shouldAlert = true;
        alertReason = 'User account locked after failed attempts';
      }

      // Check if IP is temporarily banned
      const isIpBanned = await this.isIPTemporarilyBanned(ipHash);
      if (isIpBanned) {
        shouldAlert = true;
        alertReason = 'IP temporarily banned due to brute-force attempts';
      }
    }

    // Audit log (HIGH severity for failures)
    await this.auditLogging.logAction({
      authUserId: authUserId || undefined,
      action: success ? 'login_success' : 'login_failed',
      entity: 'LoginAttempt',
      entityId: 'N/A',
      severity: success ? 'INFO' : 'HIGH',
      reason: failureReason || (success ? 'Successful authentication' : 'Failed login attempt'),
      result: success ? 'SUCCESS' : 'FAILURE',
      metadata: {
        email,
        ipHashLast4: ipHash.substring(0, 16),
      },
    });

    // Alert on suspicious patterns
    if (shouldAlert) {
      await this.alertSuspiciousActivity(email, ipHash, alertReason);
    }
  }

  /**
   * Check if user account is locked out
   */
  async isUserLockedOut(email: string): Promise<boolean> {
    if (!email) return false;

    const cutoff = new Date();
    cutoff.setMinutes(cutoff.getMinutes() - ATTEMPT_WINDOW_MINUTES);

    const failedAttempts = await this.prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        attemptedAt: { gte: cutoff },
      },
    });

    return failedAttempts >= FAILED_ATTEMPT_LIMIT;
  }

  /**
   * Check if IP is temporarily banned
   */
  async isIPTemporarilyBanned(ipHash: string): Promise<boolean> {
    if (!ipHash) return false;

    const cutoff = new Date();
    cutoff.setMinutes(cutoff.getMinutes() - ATTEMPT_WINDOW_MINUTES);

    const failedAttempts = await this.prisma.loginAttempt.count({
      where: {
        ipHash,
        success: false,
        attemptedAt: { gte: cutoff },
      },
    });

    return failedAttempts >= IP_TEMP_BAN_ATTEMPTS;
  }

  /**
   * Get failed login attempts for user
   */
  async getFailedAttempts(
    email: string,
    hours: number = 24,
  ): Promise<any[]> {
    if (!email) {
      throw new BadRequestException('email is required');
    }

    const cutoff = new Date();
    cutoff.setHours(cutoff.getHours() - hours);

    const attempts = await this.prisma.loginAttempt.findMany({
      where: {
        email,
        success: false,
        attemptedAt: { gte: cutoff },
      },
      orderBy: { attemptedAt: 'desc' },
      take: 100,
      select: {
        failureReason: true,
        attemptedAt: true,
        ipHash: true,
      },
    });

    return attempts.map(a => ({
      reason: a.failureReason,
      timestamp: a.attemptedAt,
      ipHashPrefix: a.ipHash.substring(0, 16),
    }));
  }

  /**
   * Get login activity for user (GDPR export)
   */
  async getLoginHistory(authUserId: string, days: number = 90): Promise<any[]> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const attempts = await this.prisma.loginAttempt.findMany({
      where: {
        authUserId,
        attemptedAt: { gte: cutoff },
      },
      orderBy: { attemptedAt: 'desc' },
      take: 1000,
      select: {
        success: true,
        failureReason: true,
        attemptedAt: true,
        ipHash: true,
      },
    });

    return attempts.map(a => ({
      status: a.success ? 'SUCCESS' : 'FAILED',
      reason: a.failureReason,
      timestamp: a.attemptedAt,
      ipHashPrefix: a.ipHash.substring(0, 16),
    }));
  }

  /**
   * Reset failed attempts for user (after successful password reset)
   */
  async resetFailedAttempts(email: string): Promise<void> {
    if (!email) {
      throw new BadRequestException('email is required');
    }

    await this.prisma.loginAttempt.deleteMany({
      where: {
        email,
        success: false,
      },
    });
  }

  /**
   * Alert suspicious activity (fraud detection)
   */
  private async alertSuspiciousActivity(
    email: string,
    ipHash: string,
    reason: string,
  ): Promise<void> {
    console.warn(`⚠️ SUSPICIOUS LOGIN ACTIVITY: ${reason}`, {
      email,
      ipHashPrefix: ipHash.substring(0, 16),
      timestamp: new Date().toISOString(),
    });

    // TODO: Send notification to user
    // TODO: Integrate with fraud detection service
    // TODO: Send to PagerDuty/Slack for CSR review
  }

  /**
   * Periodic cleanup: delete old login attempts
   * Runs daily via scheduler (retention: 30 days for GDPR compliance)
   */
  async cleanupOldAttempts(olderThanDays: number = 30): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const result = await this.prisma.loginAttempt.deleteMany({
      where: {
        attemptedAt: { lt: cutoff },
      },
    });

    console.log(`Cleaned up ${result.count} old login attempts`);
    return result.count;
  }
}
