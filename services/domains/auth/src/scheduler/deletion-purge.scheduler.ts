import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { BreachNotificationService } from '../admin/breach-notification.service';
import { PrismaService } from '../prisma.service';
import { DeletionService } from '../individual/deletion.service';

@Injectable()
export class DeletionPurgeScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeletionPurgeScheduler.name);
  private readonly intervalHandles: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly deletionService: DeletionService,
    private readonly breachNotificationService: BreachNotificationService,
  ) {}

  onModuleInit(): void {
    const dayMs = 24 * 60 * 60 * 1000;
    this.intervalHandles.push(setInterval(() => {
      void this.executePendingDeletions();
    }, dayMs));
    this.intervalHandles.push(setInterval(() => {
      void this.cleanupOldLoginAttempts();
    }, dayMs));
    this.intervalHandles.push(setInterval(() => {
      void this.checkOverdueBreachNotifications();
    }, dayMs));
  }

  onModuleDestroy(): void {
    for (const handle of this.intervalHandles) {
      clearInterval(handle);
    }
    this.intervalHandles.length = 0;
  }

  async executePendingDeletions(): Promise<void> {
    try {
      this.logger.log('Starting execution of pending account deletions');

      const now = new Date();
      const expiredDeletions = await this.prisma.accountDeletionRequest.findMany({
        where: {
          status: 'PENDING',
          gracePeriodEnd: {
            lte: now,
          },
        },
      });

      this.logger.log(`Found ${expiredDeletions.length} expired deletions to process`);

      const concurrency = 10;
      for (let i = 0; i < expiredDeletions.length; i += concurrency) {
        const batch = expiredDeletions.slice(i, i + concurrency);
        const promises = batch.map((deletion) => this.executeDeletion(deletion.authUserId));
        await Promise.allSettled(promises);
      }

      this.logger.log(`Completed execution of ${expiredDeletions.length} account deletions`);
    } catch (error) {
      this.logger.error('Error executing pending deletions', error instanceof Error ? error.stack : String(error));
    }
  }

  async cleanupOldLoginAttempts(): Promise<void> {
    try {
      this.logger.log('Starting cleanup of old login attempts');

      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const result = await this.prisma.loginAttempt.deleteMany({
        where: {
          attemptedAt: { lt: thirtyDaysAgo },
        },
      });

      this.logger.log(`Cleaned up ${result.count} old login attempt records`);
    } catch (error) {
      this.logger.error('Error cleaning up login attempts', error instanceof Error ? error.stack : String(error));
    }
  }

  async checkOverdueBreachNotifications(): Promise<void> {
    try {
      const pending = await this.breachNotificationService.getPendingNotifications();
      const overdue = pending.filter((event) => Number(event.hoursRemaining) < 0);

      if (overdue.length > 0) {
        this.logger.error(
          `CRITICAL: ${overdue.length} breach notifications overdue for GDPR Art. 33 compliance`,
        );
      } else {
        this.logger.log(`Breach notification check completed. Pending events: ${pending.length}`);
      }
    } catch (error) {
      this.logger.error('Error checking breach notifications', error instanceof Error ? error.stack : String(error));
    }
  }

  private async executeDeletion(authUserId: string): Promise<void> {
    try {
      this.logger.log(`Executing deletion for user: ${authUserId}`);
      await this.deletionService.executeScheduledDeletion(authUserId);
      this.logger.log(`Successfully deleted user: ${authUserId}`);
    } catch (error) {
      this.logger.error(`Failed to delete user ${authUserId}`, error instanceof Error ? error.stack : String(error));
    }
  }
}
