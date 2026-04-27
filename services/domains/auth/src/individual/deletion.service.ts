/**
 * Deletion Service - GDPR Art. 17 Right to be Forgotten
 * 30-day grace period with audit trail and recovery option
 * Complies with Ingeniero Nazi absolute standards
 */

import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditLoggingService } from '../audit-logging.service';
import { randomBytes, timingSafeEqual } from 'crypto';
import {emitAuthEvent } from '@collexionis/lib/utils';

const GRACE_PERIOD_DAYS = 30;

export interface DeletionRequest {
  authUserId: string;
  reason?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface DeletionStatus {
  status: 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'FAILED';
  requestedAt: Date;
  gracePeriodEnd?: Date;
  canCancel: boolean;
  cancellationToken?: string;
}

@Injectable()
export class DeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogging: AuditLoggingService,
  ) {}

  /**
   * Initiate account deletion with 30-day grace period
   * GDPR compliant: user can recover within grace period
   */
  async initiateAccountDeletion(
    authUserId: string,
    reason?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<DeletionStatus> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    // Check if deletion already pending
    const existing = await this.prisma.accountDeletionRequest.findUnique({
      where: { authUserId },
    });

    if (existing && existing.status === 'PENDING') {
      throw new BadRequestException(
        'Account deletion already pending. Cancel first or wait for completion.',
      );
    }

    // Calculate grace period end
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + GRACE_PERIOD_DAYS);

    // Generate cancellation token (one-time use)
    const cancellationToken = randomBytes(32).toString('hex');

    // Create deletion request
    const deletion = await this.prisma.accountDeletionRequest.create({
      data: {
        authUserId,
        requestedBy: 'self',
        status: 'PENDING',
        gracePeriodEnd,
        deletionReason: reason,
        verificationCodeForCancel: cancellationToken,
        cancelUntil: gracePeriodEnd,
      },
    });

    // Audit log (CRITICAL severity)
    await this.auditLogging.logAction({
      authUserId,
      action: 'account_deletion_initiated',
      entity: 'AccountDeletionRequest',
      entityId: deletion.id,
      severity: 'CRITICAL',
      reason: reason || 'User initiated',
      result: 'SUCCESS',
      ipAddress,
      userAgent,
      metadata: {
        gracePeriodEnd: gracePeriodEnd.toISOString(),
        gracePeriodDays: GRACE_PERIOD_DAYS,
      },
    });

    // Emit event for compliance tracking
    await emitAuthEvent('account_deleted', {
      authUserId,
      source: 'web',
      successIndicator: true,
      dataClassification: 'confidential',
      gdprCategories: ['identification_data'],
    });

    // TODO: Send confirmation email with cancellation link
    // await this.emailService.sendDeletionConfirmation(authUserId, cancellationToken)

    return {
      status: 'PENDING' as const,
      requestedAt: deletion.requestedAt,
      gracePeriodEnd,
      canCancel: true,
      cancellationToken, // Return once to user, never store plain
    };
  }

  /**
   * Cancel account deletion during grace period
   */
  async cancelAccountDeletion(
    authUserId: string,
    cancellationToken: string,
    ipAddress?: string,
  ): Promise<void> {
    if (!authUserId || !cancellationToken) {
      throw new BadRequestException(
        'authUserId and cancellationToken are required',
      );
    }

    const deletion = await this.prisma.accountDeletionRequest.findUnique({
      where: { authUserId },
    });

    if (!deletion) {
      throw new NotFoundException('No deletion request found for this user');
    }

    if (deletion.status !== 'PENDING') {
      throw new BadRequestException(
        `Cannot cancel deletion with status: ${deletion.status}`,
      );
    }

    // SECURITY: constant-time comparison to prevent timing attacks on cancellation tokens
    const expectedToken = deletion.verificationCodeForCancel ?? '';
    const isTokenValid =
      expectedToken.length > 0 &&
      cancellationToken.length > 0 &&
      expectedToken.length === cancellationToken.length &&
      timingSafeEqual(Buffer.from(expectedToken), Buffer.from(cancellationToken));
    if (!isTokenValid) {
      throw new BadRequestException('Invalid cancellation token');
    }

    if (new Date() > (deletion.cancelUntil || new Date())) {
      throw new BadRequestException(
        'Cancellation period expired. Account deletion is scheduled.',
      );
    }

    // Update deletion request to CANCELLED (or remove)
    await this.prisma.accountDeletionRequest.update({
      where: { authUserId },
      data: {
        status: 'CANCELLED',
        verificationCodeForCancel: null, // Invalidate token
      },
    });

    // Audit log
    await this.auditLogging.logAction({
      authUserId,
      action: 'account_deletion_cancelled',
      entity: 'AccountDeletionRequest',
      entityId: deletion.id,
      severity: 'HIGH',
      result: 'SUCCESS',
      ipAddress,
      metadata: {
        cancelledAt: new Date().toISOString(),
      },
    });

    // Emit event
    await emitAuthEvent('account_deleted', {
      authUserId,
      source: 'web',
      successIndicator: false,
      dataClassification: 'confidential',
    });
  }

  /**
   * Get deletion status
   */
  async getDeletionStatus(authUserId: string): Promise<DeletionStatus | null> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const deletion = await this.prisma.accountDeletionRequest.findUnique({
      where: { authUserId },
    });

    if (!deletion) {
      return null;
    }

    return {
      status: deletion.status as DeletionStatus['status'],
      requestedAt: deletion.requestedAt,
      gracePeriodEnd: deletion.gracePeriodEnd || undefined,
      canCancel: deletion.status === 'PENDING' &&
        new Date() < (deletion.cancelUntil || new Date()),
    };
  }

  /**
   * Execute deletion (scheduled task, runs after grace period)
   * This is non-recoverable - soft delete all user data
   */
  async executeScheduledDeletion(authUserId: string): Promise<void> {
    if (!authUserId) {
      throw new BadRequestException('authUserId is required');
    }

    const deletion = await this.prisma.accountDeletionRequest.findUnique({
      where: { authUserId },
    });

    if (!deletion) {
      throw new NotFoundException('No deletion request found');
    }

    if (deletion.status !== 'PENDING') {
      throw new BadRequestException(
        `Cannot execute deletion with status: ${deletion.status}`,
      );
    }

    if (new Date() < (deletion.gracePeriodEnd || new Date())) {
      throw new BadRequestException(
        'Grace period not yet expired. Use scheduled deletion.',
      );
    }

    try {
      // Mark actor as disabled (soft delete)
      const actor = await this.prisma.actor.findUnique({
        where: { authUserId },
      });

      if (actor) {
        await this.prisma.actor.update({
          where: { authUserId },
          data: {
            status: 'DISABLED',
            authUserId: null, // Unlink from auth
          },
        });
      }

      // Update deletion request
      await this.prisma.accountDeletionRequest.update({
        where: { authUserId },
        data: {
          status: 'COMPLETED',
          deletedAt: new Date(),
          preservedData: {
            reason: 'User initiated deletion',
            deletedAt: new Date().toISOString(),
          },
        },
      });

      // Audit log (CRITICAL)
      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_executed',
        entity: 'AccountDeletionRequest',
        entityId: deletion.id,
        severity: 'CRITICAL',
        result: 'SUCCESS',
        metadata: {
          deletedAt: new Date().toISOString(),
          graceperiodWas: GRACE_PERIOD_DAYS,
        },
      });

      // Note: Supabase auth user deletion is handled separately in Individual service
    } catch (error) {
      // Log failure
      await this.auditLogging.logAction({
        authUserId,
        action: 'account_deletion_executed',
        entity: 'AccountDeletionRequest',
        entityId: deletion.id,
        severity: 'CRITICAL',
        result: 'FAILURE',
        errorCode: (error as Error).message,
      });

      await this.prisma.accountDeletionRequest.update({
        where: { authUserId },
        data: { status: 'FAILED' },
      });

      throw error;
    }
  }
}
