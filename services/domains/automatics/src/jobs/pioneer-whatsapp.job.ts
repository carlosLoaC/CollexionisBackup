import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

type PioneerWhatsAppSummary = {
  processed: number;
  invited: number;
  errors: number;
  skipped: number;
};

/**
 * PioneerWhatsAppJob
 *
 * Daily batch processor for WhatsApp group invitations to pioneer users.
 * Sends WhatsApp messages with group link/invitation to users who:
 * - Verified email (has profile)
 * - Consented to WhatsApp group (whatsappConsent = true)
 * - Provided phone number in E.164 format
 * - Haven't been invited yet (invitedAt = null)
 *
 * Flow:
 * 1. Query PioneerLead records with above conditions
 * 2. For each record:
 *    - Send WhatsApp message via configured provider (Twilio, Wha.Cloud, etc.)
 *    - Message contains: greeting + group link/instructions
 *    - Mark invitedAt = now() on success
 * 3. Return summary
 *
 * TODO: Configure WhatsApp provider
 * Supported options:
 * - Twilio WhatsApp (WHATSAPP_PROVIDER=twilio)
 * - Wha.Cloud (WHATSAPP_PROVIDER=wha-cloud)
 * - MessageBird (WHATSAPP_PROVIDER=messagebird)
 * - Custom webhook (WHATSAPP_PROVIDER=webhook)
 *
 * Required env vars:
 * - WHATSAPP_PROVIDER: provider type
 * - WHATSAPP_API_KEY: API key for provider
 * - WHATSAPP_PHONE_NUMBER: sender phone in E.164 format (+1234567890)
 * - PIONEER_GROUP_LINK: WhatsApp group invite link (if using direct link message)
 */
@Injectable()
export class PioneerWhatsAppJob {
  private readonly logger = new Logger(PioneerWhatsAppJob.name);
  private readonly provider: string;
  private readonly apiKey: string;
  private readonly senderPhone: string;
  private readonly groupLink: string;
  private readonly webhookUrl: string;
  private readonly batchSize = 50; // Process max 50 per run to avoid rate limits

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.provider = this.configService.get<string>('WHATSAPP_PROVIDER') || 'disabled';
    this.apiKey = this.configService.get<string>('WHATSAPP_API_KEY') || '';
    this.senderPhone = this.configService.get<string>('WHATSAPP_PHONE_NUMBER') || '';
    this.groupLink = this.configService.get<string>('PIONEER_GROUP_LINK') || '';
    this.webhookUrl = this.configService.get<string>('PIONEER_WHATSAPP_INVITE_WEBHOOK_URL') || '';
  }

  async run(): Promise<PioneerWhatsAppSummary> {
    this.logger.log('PioneerWhatsAppJob: starting...');

    const summary: PioneerWhatsAppSummary = { processed: 0, invited: 0, errors: 0, skipped: 0 };

    const pioneerDelegate = (this.prisma as unknown as {
      pioneerLead?: {
        findMany: (args: unknown) => Promise<Array<{ id: string; email: string | null; whatsappPhone: string | null; convertedProfileId: string | null }>>;
        update: (args: unknown) => Promise<unknown>;
      };
    }).pioneerLead;

    if (!pioneerDelegate) {
      this.logger.warn('PioneerWhatsAppJob: PioneerLead model not available in Prisma client; skipping');
      return summary;
    }

    // Allow either provider credentials OR webhook integration.
    const hasProvider = this.provider !== 'disabled' && !!this.apiKey && !!this.senderPhone;
    const hasWebhook = !!this.webhookUrl;
    if (!hasProvider && !hasWebhook) {
      this.logger.warn('PioneerWhatsAppJob: no provider/webhook configured — exiting');
      return summary;
    }

    try {
      // Find pioneers who:
      // 1. Verified email (has profile)
      // 2. Consented to WhatsApp
      // 3. Provided phone
      // 4. Haven't been invited yet
      const pioneers = await pioneerDelegate.findMany({
        where: {
          convertedAt: { not: null },
          convertedProfileId: { not: null },
          whatsappConsent: true,
          whatsappPhone: { not: null },
          invitedAt: null,
        },
        select: {
          id: true,
          email: true,
          whatsappPhone: true,
          convertedProfileId: true,
        },
        take: this.batchSize,
        orderBy: { convertedAt: 'asc' }, // Process oldest first (FIFO)
      });

      this.logger.log(`PioneerWhatsAppJob: Found ${pioneers.length} pioneers to invite`);

      for (const pioneer of pioneers) {
        summary.processed++;
        try {
          const sent = await this.sendWhatsAppInvitation(pioneer.whatsappPhone!, pioneer.email!);
          if (sent) {
            summary.invited++;

            // Mark as invited
            await pioneerDelegate.update({
              where: { id: pioneer.id },
              data: { invitedAt: new Date() },
            });

            this.logger.log(`Sent WhatsApp to pioneer: ${pioneer.email} (${pioneer.whatsappPhone})`);
          } else {
            summary.skipped++;
          }
        } catch (error) {
          summary.errors++;
          this.logger.error(`Error sending WhatsApp to ${pioneer.email}:`, {
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      this.logger.log(
        `PioneerWhatsAppJob: done — processed=${summary.processed}, invited=${summary.invited}, skipped=${summary.skipped}, errors=${summary.errors}`,
      );
    } catch (error) {
      this.logger.error('PioneerWhatsAppJob failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }

    return summary;
  }

  private async sendWhatsAppInvitation(phoneNumber: string, email: string): Promise<boolean> {
    if (!this.groupLink) {
      this.logger.warn('PIONEER_GROUP_LINK not configured — skipping WhatsApp invitations');
      return false;
    }

    // Preferred integration: outbound webhook that invokes your WhatsApp provider.
    if (this.webhookUrl) {
      try {
        const response = await firstValueFrom(
          this.httpService.post(
            this.webhookUrl,
            {
              email,
              phoneNumber,
              groupLink: this.groupLink,
              channel: 'whatsapp',
              source: 'automatics:pioneer-whatsapp',
            },
            {
              timeout: 10_000,
              headers: {
                'content-type': 'application/json',
                ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
              },
            },
          ),
        );

        if (response.status >= 200 && response.status < 300) {
          return true;
        }

        this.logger.warn('PioneerWhatsAppJob: webhook returned non-2xx', {
          status: response.status,
          email,
        });
        return false;
      } catch (error) {
        this.logger.error('PioneerWhatsAppJob: webhook send failed', {
          email,
          message: error instanceof Error ? error.message : String(error),
        });
        return false;
      }
    }

    // TODO: Implement actual WhatsApp message sending
    // Based on configured provider:
    // - Twilio: Use twilio-sdk
    // - Wha.Cloud: Call their API with phone + message
    // - MessageBird: Call their API
    // - Custom webhook: POST to custom endpoint

    // Example Twilio implementation:
    /*
    if (this.provider === 'twilio') {
      const twilio = require('twilio')(accountSid, authToken);
      try {
        await twilio.messages.create({
          from: `whatsapp:${this.senderPhone}`,
          to: `whatsapp:${phoneNumber}`,
          body: `¡Hola pionero/a! 🎉\n\n¡Bienvenido/a a la comunidad de Collexionis!\n\nÚnete a nuestro grupo de WhatsApp para discutir mejoras, reportar problemas y conectar con otros pioneros:\n\n${this.groupLink}`,
        });
        return true;
      } catch (error) {
        throw error;
      }
    }
    */

    // Without a concrete provider implementation, never mark as invited.
    this.logger.warn('PioneerWhatsAppJob: provider flow not implemented, skipping invite mark', {
      provider: this.provider,
      email,
    });
    return false;
  }
}
