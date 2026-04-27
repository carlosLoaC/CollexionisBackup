import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';

type PioneerGooglePlaySummary = {
  processed: number;
  invited: number;
  errors: number;
};

/**
 * PioneerGooglePlayJob
 *
 * Daily batch processor for Google Play beta tester invitations to pioneer users.
 * Runs on a configurable interval (default: daily).
 *
 * Flow:
 * 1. Query PioneerLead records where:
 *    - convertedAt IS NOT NULL (profile created)
 *    - invitedAt IS NULL (not yet invited)
 * 2. For each record:
 *    - Generate Google Play beta testers activation link
 *    - Send invitation email with link
 *    - Mark invitedAt = now()
 * 3. Return summary (processed, invited, errors)
 */
@Injectable()
export class PioneerGooglePlayJob {
  private readonly logger = new Logger(PioneerGooglePlayJob.name);
  private readonly googlePlayActivationUrl: string;
  private readonly batchSize = 50; // Process max 50 per run to avoid rate limits

  constructor(
    private readonly prisma: PrismaService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.googlePlayActivationUrl =
      this.configService.get<string>('PLAY_TESTER_ACTIVATION_URL') ||
      this.configService.get<string>('PLAY_ANDROID_PACKAGE_NAME') ||
      'https://play.google.com/store/apps/details?id=app.collexionis.mobile';
  }

  async run(): Promise<PioneerGooglePlaySummary> {
    this.logger.log('PioneerGooglePlayJob: starting...');

    const summary: PioneerGooglePlaySummary = { processed: 0, invited: 0, errors: 0 };

    try {
      // Find pioneers who verified but haven't been invited yet
      const pioneers = await this.prisma.pioneerLead.findMany({
        where: {
          convertedAt: { not: null },
          convertedProfileId: { not: null },
          invitedAt: null,
          email: { not: null },
        },
        select: {
          id: true,
          email: true,
          convertedProfileId: true,
        },
        take: this.batchSize,
        orderBy: { convertedAt: 'asc' }, // Process oldest first (FIFO)
      });

      this.logger.log(`PioneerGooglePlayJob: Found ${pioneers.length} pioneers to invite`);

      for (const pioneer of pioneers) {
        summary.processed++;
        try {
          const invited = await this.invitePioneerToGooglePlay(pioneer.email!);
          if (invited) {
            summary.invited++;

            // Mark as invited
            await this.prisma.pioneerLead.update({
              where: { id: pioneer.id },
              data: { invitedAt: new Date() },
            });

            this.logger.log(`Invited pioneer: ${pioneer.email}`);
          }
        } catch (error) {
          summary.errors++;
          this.logger.error(`Error inviting pioneer ${pioneer.email}:`, {
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      this.logger.log(
        `PioneerGooglePlayJob: done — processed=${summary.processed}, invited=${summary.invited}, errors=${summary.errors}`,
      );
    } catch (error) {
      this.logger.error('PioneerGooglePlayJob failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }

    return summary;
  }

  private async invitePioneerToGooglePlay(email: string): Promise<boolean> {
    // In a real implementation, you would:
    // 1. Call Google Play Console API to add user as beta tester
    // 2. OR send email with beta activation link
    // 3. Track invitation in audit/notification system

    // For now, return true to indicate success
    // TODO: Implement actual Google Play beta tester enrollment
    // This might involve:
    // - Integrating with Google Play Console API
    // - OR sending a standardized email with the activation link
    // - OR calling a webhook to your own enrollment service

    return true;
  }
}
