import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Ip,
  Post,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';

const FUNNEL_STEPS = [
  'CHECKOUT_OPENED',
  'METHOD_SELECTED',
  'PAYMENT_SUBMITTED',
  'PAYMENT_SUCCEEDED',
  'PAYMENT_FAILED',
  'CHECKOUT_ABANDONED',
] as const;

class CreateIntentDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @Type(() => Number) @IsInt() @Min(1)
  amountCents!: number;

  @IsOptional() @IsString() @MaxLength(8)
  currency?: string;

  @IsOptional() @IsString() @MaxLength(128)
  subscriptionId?: string;

  @IsOptional() @IsString() @MaxLength(32)
  paymentMethod?: string;

  @IsOptional() @IsString() @MaxLength(4)
  clientCountry?: string;
}

class FunnelEventDto {
  @IsOptional() @IsString() @MaxLength(128)
  authUserId?: string;

  @IsOptional() @IsString() @MaxLength(128)
  paymentIntentId?: string;

  @IsEnum(FUNNEL_STEPS)
  step!: (typeof FUNNEL_STEPS)[number];

  @IsOptional() @IsString() @MaxLength(128)
  planId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  amountCents?: number;

  @IsOptional() @IsString() @MaxLength(8)
  currency?: string;

  @IsOptional() @IsString() @MaxLength(32)
  paymentMethod?: string;

  @IsOptional() @IsString() @MaxLength(4)
  clientCountry?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  durationMs?: number;
}

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  private assertInternalAuth(xSystemApiKey?: string, xServiceToken?: string) {
    const expectedSystem = String(process.env.SYSTEM_API_KEY || '').trim();
    const expectedService = String(process.env.SERVICE_TOKEN_INTERNAL || '').trim();
    const providedSystem = String(xSystemApiKey || '').trim();
    const providedService = String(xServiceToken || '').trim();
    const okSystem = expectedSystem && providedSystem && expectedSystem === providedSystem;
    const okService = expectedService && providedService && expectedService === providedService;
    if (!okSystem && !okService) {
      throw new BadRequestException('Invalid internal service credential');
    }
  }

  @Post('intent')
  @ApiOperation({ summary: 'Create a PaymentIntent (SANDBOX during beta).' })
  async createIntent(
    @Body() body: CreateIntentDto,
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const intent = await this.payments.createIntent({
      authUserId: body.authUserId,
      amountCents: body.amountCents,
      currency: body.currency,
      subscriptionId: body.subscriptionId,
      paymentMethod: body.paymentMethod,
      clientCountry: body.clientCountry,
    });
    return {
      status: 'ok',
      live: this.payments.isLive(),
      intent: {
        id: intent.id,
        status: intent.status,
        amountCents: intent.amountCents,
        currency: intent.currency,
        createdAt: intent.createdAt,
      },
    };
  }

  @Post('funnel')
  @ApiOperation({ summary: 'Record a payment funnel telemetry event.' })
  async logFunnel(
    @Body() body: FunnelEventDto,
    @Headers('user-agent') userAgent?: string,
    @Ip() ip?: string,
  ) {
    const row = await this.payments.logFunnel({
      authUserId: body.authUserId ?? null,
      paymentIntentId: body.paymentIntentId ?? null,
      step: body.step,
      planId: body.planId ?? null,
      amountCents: body.amountCents ?? null,
      currency: body.currency ?? null,
      paymentMethod: body.paymentMethod ?? null,
      clientCountry: body.clientCountry ?? null,
      ip: ip ?? null,
      userAgent: userAgent ?? null,
      durationMs: body.durationMs ?? null,
    });
    return { status: 'ok', event: row };
  }

  @Post('webhook/stripe')
  @ApiOperation({ summary: 'Stripe webhook endpoint (HMAC verified).' })
  async stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    const secret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    const rawBody = req.rawBody?.toString('utf8') ?? '';
    if (!secret) {
      if (this.payments.isLive()) {
        throw new BadRequestException('STRIPE_WEBHOOK_SECRET is required when FEATURE_PAYMENTS_LIVE=true');
      }
      // Beta mode: accept without verification but log for audit.
      return { status: 'ok', verified: false, mode: 'beta' };
    }
    const ok = this.payments.verifyStripeSignature(rawBody, signature, secret);
    if (!ok) throw new BadRequestException('Invalid Stripe signature');

    try {
      const event = JSON.parse(rawBody);
      const result = await this.payments.handleWebhookEvent(event);
      return { status: 'ok', verified: true, ...result };
    } catch {
      throw new BadRequestException('Invalid JSON body');
    }
  }
}
