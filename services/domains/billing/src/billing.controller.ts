import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsUrl, Max, Min } from 'class-validator';
import { BadRequestException, Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { Param } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BillingService } from './billing.service';

class BillingQuoteQueryDto {
  @IsOptional()
  @IsIn(['starter', 'pro', 'enterprise'])
  plan?: 'starter' | 'pro' | 'enterprise';

  @IsOptional()
  @IsIn(['CO', 'MX', 'BR', 'AR', 'CL'])
  country?: 'CO' | 'MX' | 'BR' | 'AR' | 'CL';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  seats = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(36)
  months = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(10_000)
  avgTicketUsd?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500_000)
  estimatedTransactions?: number;
}

class CommissionEstimateDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  subtotalUsd!: number;

  @IsOptional()
  @IsIn(['starter', 'pro', 'enterprise'])
  plan?: 'starter' | 'pro' | 'enterprise';

  @IsOptional()
  @IsIn(['wallet_bundle', 'direct_charge'])
  rail?: 'wallet_bundle' | 'direct_charge';
}

class ChargeTokensDto {
  kind!: string;
  referenceId?: string;
  description?: string;
}

class CreateCheckoutDto {
  @IsIn(['PLUS', 'PRO'])
  plan!: 'PLUS' | 'PRO';

  @IsIn(['month', 'year'])
  interval!: 'month' | 'year';

  @IsUrl({ require_protocol: true }, { message: 'successUrl must be a valid URL' })
  successUrl!: string;

  @IsUrl({ require_protocol: true }, { message: 'cancelUrl must be a valid URL' })
  cancelUrl!: string;
}

class BillingPortalDto {
  @IsUrl({ require_protocol: true }, { message: 'returnUrl must be a valid URL' })
  returnUrl!: string;
}

@ApiTags('Billing')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  private assertInternalAuth(
    xSystemKey?: string,
    xSystemApiKey?: string,
    xServiceToken?: string,
  ) {
    const expectedSystemApiKey = String(process.env.SYSTEM_API_KEY || '').trim();
    const expectedServiceToken = String(process.env.SERVICE_TOKEN_INTERNAL || '').trim();

    const providedSystemKey = String(xSystemKey || xSystemApiKey || '').trim();
    const providedServiceToken = String(xServiceToken || '').trim();
    const systemMatched = expectedSystemApiKey && providedSystemKey && expectedSystemApiKey === providedSystemKey;
    const serviceMatched = expectedServiceToken && providedServiceToken && expectedServiceToken === providedServiceToken;

    if (!systemMatched && !serviceMatched) {
      throw new BadRequestException('Invalid internal service credential');
    }
  }

  @Get('plans')
  @ApiOperation({ summary: 'List available subscription plans' })
  @ApiResponse({ status: 200, description: 'Plans listed successfully' })
  getPlans() {
    return this.billingService.getPlans();
  }

  @Get('subscription/plan/:actorId')
  @ApiOperation({ summary: 'Resolve current plan info for a mobile/web actor' })
  getPlanInfo(@Param('actorId') actorId: string) {
    return this.billingService.getPlanInfo(actorId);
  }

  @Get('subscription/current/:actorId')
  @ApiOperation({ summary: 'Resolve current subscription snapshot for an actor' })
  getCurrentSubscription(@Param('actorId') actorId: string) {
    return this.billingService.getCurrentSubscription(actorId);
  }

  @Post('subscription/provision/:actorId/:profileId')
  @ApiOperation({ summary: 'Provision billing state for a newly created actor' })
  provisionNewActor(
    @Param('actorId') actorId: string,
    @Param('profileId') profileId: string,
  ) {
    return this.billingService.provisionNewActor(actorId, profileId);
  }

  @Post('subscription/checkout')
  @ApiOperation({ summary: 'Create a checkout session for PLUS/PRO purchases' })
  createCheckout(
    @Headers('x-actor-id') actorId: string,
    @Body() body: CreateCheckoutDto,
  ) {
    return this.billingService.createCheckoutSession(actorId, body);
  }

  @Post('subscription/portal')
  @ApiOperation({ summary: 'Create a billing portal return session' })
  createPortal(@Body() body: BillingPortalDto) {
    return this.billingService.createBillingPortalSession(body);
  }

  @Get('tokens/balance/:actorId')
  @ApiOperation({ summary: 'Get current token balance for an actor' })
  getTokenBalance(@Param('actorId') actorId: string) {
    return this.billingService.getTokenBalance(actorId);
  }

  @Get('tokens/history/:actorId')
  @ApiOperation({ summary: 'Get token ledger history for an actor' })
  getTokenHistory(@Param('actorId') actorId: string) {
    return this.billingService.getTokenHistory(actorId);
  }

  @Post('tokens/charge')
  @ApiOperation({ summary: 'Charge tokens against the current actor ledger' })
  chargeTokens(
    @Headers('x-actor-id') actorId: string,
    @Body() body: ChargeTokensDto,
  ) {
    return this.billingService.chargeTokens(actorId, body);
  }

  @Get('quote')
  @ApiOperation({ summary: 'Generate subscription + payment-rail quote optimized for collector economics' })
  @ApiQuery({ name: 'plan', required: false, enum: ['starter', 'pro', 'enterprise'] })
  @ApiQuery({ name: 'country', required: false, enum: ['CO', 'MX', 'BR', 'AR', 'CL'] })
  @ApiQuery({ name: 'seats', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'months', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'avgTicketUsd', required: false, type: Number, example: 1.2 })
  @ApiQuery({ name: 'estimatedTransactions', required: false, type: Number, example: 1000 })
  @ApiResponse({ status: 200, description: 'Quote generated successfully' })
  getQuote(@Query() query: BillingQuoteQueryDto) {
    return this.billingService.getQuote(query);
  }

  @Post('internal/commission-estimate')
  @ApiOperation({ summary: 'Internal endpoint to estimate commissions and fees for market transactions' })
  @ApiResponse({ status: 200, description: 'Commission estimate generated' })
  estimateCommission(
    @Headers('x-system-key') xSystemKey: string,
    @Headers('x-system-api-key') xSystemApiKey: string,
    @Headers('x-service-token') xServiceToken: string,
    @Body() body: CommissionEstimateDto,
  ) {
    this.assertInternalAuth(xSystemKey, xSystemApiKey, xServiceToken);
    return this.billingService.estimateCommission(body);
  }
}
