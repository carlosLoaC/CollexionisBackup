import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import type {
  EconomyPaymentFunnelStep,
  EconomyPaymentIntent,
  EconomyPaymentStatus,
  Prisma,
} from '@collexionis/lib/prisma-client';
import * as crypto from 'node:crypto';
import { PrismaService } from '../prisma.service';

export interface CreateIntentInput {
  authUserId: string;
  amountCents: number;
  currency?: string;
  subscriptionId?: string;
  paymentMethod?: string;
  clientCountry?: string;
  metadata?: Record<string, unknown>;
}

export interface LogFunnelInput {
  authUserId?: string | null;
  paymentIntentId?: string | null;
  step: EconomyPaymentFunnelStep;
  planId?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  paymentMethod?: string | null;
  clientCountry?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}

const FEATURE_PAYMENTS_LIVE = String(process.env.FEATURE_PAYMENTS_LIVE || '').trim().toLowerCase() === 'true';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(private readonly prisma: PrismaService) {}

  isLive(): boolean {
    return FEATURE_PAYMENTS_LIVE;
  }

  /**
   * Creates a PaymentIntent. When the feature flag is OFF (beta default),
   * the intent is persisted with status=SANDBOX and no external gateway
   * call is made — we only record telemetry.
   */
  async createIntent(input: CreateIntentInput): Promise<EconomyPaymentIntent> {
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
      throw new BadRequestException('amountCents must be a positive integer');
    }

    const status: EconomyPaymentStatus = FEATURE_PAYMENTS_LIVE ? 'PENDING' : 'SANDBOX';
    const currency = (input.currency || 'USD').toUpperCase();

    try {
      const intent = await this.prisma.economyPaymentIntent.create({
        data: {
          authUserId: input.authUserId,
          subscriptionId: input.subscriptionId ?? null,
          status,
          amountCents: input.amountCents,
          currency,
          provider: 'stripe',
          paymentMethod: input.paymentMethod ?? null,
          clientCountry: input.clientCountry ?? null,
          metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });

      if (FEATURE_PAYMENTS_LIVE) {
        // Real gateway integration is deferred. When enabled, call Stripe
        // SDK here, then patch the intent with providerIntentId.
        this.logger.warn(
          `FEATURE_PAYMENTS_LIVE=true but Stripe SDK integration is not wired yet for intent=${intent.id}`,
        );
      }

      return intent;
    } catch (err) {
      this.logger.error('createIntent failed', err as Error);
      throw new InternalServerErrorException('Failed to create payment intent');
    }
  }

  async logFunnel(input: LogFunnelInput) {
    const row = await this.prisma.economyPaymentFunnelEvent.create({
      data: {
        authUserId: input.authUserId ?? null,
        paymentIntentId: input.paymentIntentId ?? null,
        step: input.step,
        planId: input.planId ?? null,
        amountCents: input.amountCents ?? null,
        currency: input.currency ? String(input.currency).toUpperCase().slice(0, 8) : null,
        paymentMethod: input.paymentMethod ?? null,
        clientCountry: input.clientCountry ?? null,
        ipHash: input.ip ? this.hashIp(input.ip) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
        durationMs: input.durationMs ?? null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
      select: { id: true, step: true, createdAt: true },
    });
    return row;
  }

  /**
   * Verifies a Stripe webhook signature. Uses the canonical v1 scheme:
   *   `t=<unix>,v1=<hmac_sha256(t + "." + rawBody, secret)>`
   * Returns true if any v1 signature in the header matches.
   */
  verifyStripeSignature(rawBody: string, signatureHeader: string | undefined, secret: string): boolean {
    if (!signatureHeader || !secret) return false;
    const parts = signatureHeader.split(',').map((s) => s.trim());
    const timestamp = parts.find((p) => p.startsWith('t='))?.slice(2);
    const signatures = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
    if (!timestamp || signatures.length === 0) return false;

    const payload = `${timestamp}.${rawBody}`;
    const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    return signatures.some((sig) => {
      try {
        const sigBuf = Buffer.from(sig, 'hex');
        return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
      } catch {
        return false;
      }
    });
  }

  async handleWebhookEvent(event: { type: string; data?: { object?: { id?: string; status?: string } } }) {
    const type = event.type;
    const intentId = event.data?.object?.id;
    this.logger.log(`webhook event=${type} intent=${intentId ?? 'n/a'}`);

    if (!intentId) return { processed: false, reason: 'no-intent-id' };

    const intent = await this.prisma.economyPaymentIntent.findFirst({
      where: { providerIntentId: intentId },
      select: { id: true },
    });
    if (!intent) return { processed: false, reason: 'intent-not-found' };

    const mapped = this.mapStripeEventToStatus(type);
    if (!mapped) return { processed: false, reason: 'event-ignored' };

    await this.prisma.economyPaymentIntent.update({
      where: { id: intent.id },
      data: { status: mapped },
    });
    return { processed: true, status: mapped };
  }

  private mapStripeEventToStatus(eventType: string): EconomyPaymentStatus | null {
    switch (eventType) {
      case 'payment_intent.succeeded':
        return 'SUCCEEDED';
      case 'payment_intent.payment_failed':
        return 'FAILED';
      case 'payment_intent.canceled':
        return 'CANCELED';
      case 'charge.refunded':
        return 'REFUNDED';
      case 'payment_intent.processing':
        return 'PROCESSING';
      default:
        return null;
    }
  }

  private hashIp(ip: string): string {
    const salt = String(process.env.IP_HASH_SALT || 'collexionis-beta');
    return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 64);
  }
}
