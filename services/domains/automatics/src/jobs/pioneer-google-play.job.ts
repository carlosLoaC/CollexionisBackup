import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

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
  private readonly enrollmentWebhookUrl: string;
  private readonly enrollmentWebhookToken: string;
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
    this.enrollmentWebhookUrl = this.configService.get<string>('PIONEER_PLAY_ENROLLMENT_WEBHOOK_URL') || '';
    this.enrollmentWebhookToken = this.configService.get<string>('PIONEER_PLAY_ENROLLMENT_WEBHOOK_TOKEN') || '';
  }

  async run(): Promise<PioneerGooglePlaySummary> {
    this.logger.log('PioneerGooglePlayJob: starting...');

    const summary: PioneerGooglePlaySummary = { processed: 0, invited: 0, errors: 0 };

    const pioneerDelegate = (this.prisma as unknown as {
      pioneerLead?: {
        findMany: (args: unknown) => Promise<Array<{ id: string; email: string | null; convertedProfileId: string | null }>>;
        update: (args: unknown) => Promise<unknown>;
      };
    }).pioneerLead;

    if (!pioneerDelegate) {
      this.logger.warn('PioneerGooglePlayJob: PioneerLead model not available in Prisma client; skipping');
      return summary;
    }

    try {
      // Find pioneers who verified but haven't been invited yet
      const pioneers = await pioneerDelegate.findMany({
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
            await pioneerDelegate.update({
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
    if (!this.enrollmentWebhookUrl) {
      this.logger.warn('PioneerGooglePlayJob: enrollment webhook not configured; skipping invite mark', {
        email,
      });
      return false;
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          this.enrollmentWebhookUrl,
          {
            email,
            activationUrl: this.googlePlayActivationUrl,
            source: 'automatics:pioneer-google-play',
          },
          {
            timeout: 10_000,
            headers: {
              'content-type': 'application/json',
              ...(this.enrollmentWebhookToken
                ? { authorization: `Bearer ${this.enrollmentWebhookToken}` }
                : {}),
            },
          },
        ),
      );

      if (response.status >= 200 && response.status < 300) {
        return true;
      }

      this.logger.warn('PioneerGooglePlayJob: enrollment webhook returned non-2xx', {
        status: response.status,
        email,
      });
      return false;
    } catch (error) {
      this.logger.error('PioneerGooglePlayJob: enrollment webhook failed', {
        email,
        message: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}
