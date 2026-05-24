import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { EconomyService } from './economy.service';

const ACHIEVEMENT_CODES = [
  'PIONEER',
  'FIRST_WIKI_EDIT',
  'FIRST_TRADE_COMPLETED',
  'FIRST_MARKETPLACE_SALE',
] as const;

const CONSUMPTION_REASONS = [
  'CONSUMPTION_ADVISOR_MATCH',
  'CONSUMPTION_AGENT_MATCH',
  'CONSUMPTION_MARKETPLACE_LIST',
  'CONSUMPTION_MARKETPLACE_COMMISSION',
  'CONSUMPTION_TOKEN_TRANSFER_SENT',
] as const;

const ACTION_TYPES = ['advisor', 'agent'] as const;

class PreviewCostDto {
  @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000_000)
  rarityScore!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  supplyRatio!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  visibilityRatio!: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000)
  marketValueUsd?: number;

  @IsOptional() @IsEnum(ACTION_TYPES)
  actionType?: (typeof ACTION_TYPES)[number];
}

class RecordConsumptionDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @IsString() @MaxLength(64)
  operation!: string;

  @IsEnum(CONSUMPTION_REASONS)
  reason!: (typeof CONSUMPTION_REASONS)[number];

  @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000_000)
  rarityScore!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  supplyRatio!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  visibilityRatio!: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000)
  marketValueUsd?: number;

  @IsOptional() @IsEnum(ACTION_TYPES)
  actionType?: (typeof ACTION_TYPES)[number];

  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}

class RecordRefundDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @IsString() @MaxLength(64)
  originalLedgerId!: string;

  @IsString() @MaxLength(80)
  refundReason!: string;

  @IsOptional() @IsBoolean()
  forceFull?: boolean;

  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}

class CreditAchievementDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @IsEnum(ACHIEVEMENT_CODES)
  code!: (typeof ACHIEVEMENT_CODES)[number];

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000)
  points?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000)
  tokensGranted?: number;

  @IsOptional() @IsBoolean()
  grantNow?: boolean;
}

class PublicationFeeDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @Type(() => Number) @IsNumber() @Min(0)
  priceCop = 0;

  @IsString() @MaxLength(128)
  listingRef!: string;

  @IsIn(['ForSale', 'ForAuction'])
  listingType!: 'ForSale' | 'ForAuction';

  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}

class MarketplaceCommissionDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @Type(() => Number) @IsNumber() @IsPositive()
  saleAmountCop!: number;

  @IsString() @MaxLength(128)
  offerId!: string;

  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}

@ApiTags('Economy')
@Controller('economy')
export class EconomyController {
  constructor(private readonly economy: EconomyService) {}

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

  @Get('policy')
  @ApiOperation({ summary: 'Return the current token pricing policy (beta).' })
  getPolicy() {
    return { status: 'ok', policy: this.economy.getPolicy() };
  }

  @Get('plans')
  @ApiOperation({ summary: 'List active EconomyPlan tiers.' })
  async getPlans() {
    const plans = await this.economy.listPlans();
    return { status: 'ok', plans };
  }

  @Get('balance/:authUserId')
  @ApiOperation({ summary: 'Current AIToken balance for a user.' })
  async getBalance(@Param('authUserId') authUserId: string) {
    const balance = await this.economy.getBalance(authUserId);
    return { status: 'ok', authUserId, balance };
  }

  @Get('ledger/:authUserId')
  @ApiOperation({ summary: 'Latest ledger rows for a user (auditable).' })
  async getLedger(
    @Param('authUserId') authUserId: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = limitRaw ? Number(limitRaw) : 50;
    const rows = await this.economy.getLedger(authUserId, Number.isFinite(limit) ? limit : 50);
    return { status: 'ok', count: rows.length, rows };
  }

  @Post('preview')
  @ApiOperation({ summary: 'Compute pricing breakdown without persisting (read-only).' })
  previewCost(@Body() body: PreviewCostDto) {
    const breakdown = this.economy.previewCost({
      rarityScore: body.rarityScore,
      supplyRatio: body.supplyRatio,
      visibilityRatio: body.visibilityRatio,
      marketValueUsd: body.marketValueUsd,
      actionType: body.actionType,
    });
    return { status: 'ok', breakdown };
  }

  @Post('consumption')
  @ApiOperation({ summary: 'Record a scarcity-aware token consumption (internal).' })
  async recordConsumption(
    @Body() body: RecordConsumptionDto,
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const result = await this.economy.recordConsumption({
      authUserId: body.authUserId,
      operation: body.operation,
      reason: body.reason,
      scarcity: {
        rarityScore: body.rarityScore,
        supplyRatio: body.supplyRatio,
        visibilityRatio: body.visibilityRatio,
        marketValueUsd: body.marketValueUsd,
        actionType: body.actionType,
      },
      metadata: body.metadata,
    });
    return { status: 'ok', ...result };
  }

  @Post('refund')
  @ApiOperation({ summary: 'Refund a previous consumption per policy tier (internal).' })
  async recordRefund(
    @Body() body: RecordRefundDto,
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const result = await this.economy.recordRefund({
      authUserId: body.authUserId,
      originalLedgerId: body.originalLedgerId,
      refundReason: body.refundReason,
      forceFull: body.forceFull,
      metadata: body.metadata,
    });
    return { status: 'ok', ...result };
  }

  @Post('achievement')
  @ApiOperation({ summary: 'Credit an achievement unlock (idempotent).' })
  async creditAchievement(
    @Body() body: CreditAchievementDto,
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const result = await this.economy.creditAchievement({
      authUserId: body.authUserId,
      code: body.code,
      points: body.points,
      tokensGranted: body.tokensGranted,
      grantNow: Boolean(body.grantNow),
    });
    return { status: 'ok', ...result };
  }

  @Post('provision/welcome-grant')
  @ApiOperation({ summary: 'Emite el welcome grant (15 créditos) para un actor recién creado. Idempotente.' })
  async provisionWelcomeGrant(
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
    @Body() body: { authUserId: string } = { authUserId: '' },
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    if (!body.authUserId) throw new BadRequestException('authUserId is required');
    const result = await this.economy.provisionWelcomeGrant(body.authUserId);
    return { status: 'ok', ...result };
  }

  @Post('provision/pioneer-grant')
  @ApiOperation({ summary: 'Emite el grant vitalicio pionero (2000 créditos one-time). Idempotente.' })
  async provisionPioneerGrant(
    @Headers('x-system-api-key') xSystemApiKey?: string,
    @Headers('x-service-token') xServiceToken?: string,
    @Body() body: { authUserId: string } = { authUserId: '' },
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    if (!body.authUserId) throw new BadRequestException('authUserId is required');
    const result = await this.economy.provisionPioneerGrant(body.authUserId);
    return { status: 'ok', ...result };
  }

  @Post('transfer')
  @ApiOperation({ summary: 'Transferencia P2P de créditos entre usuarios (regalo, vaca grupal, etc.).' })
  async transferTokens(
    @Headers('x-actor-id') fromAuthUserId: string,
    @Body() body: { toAuthUserId: string; amount: number; note?: string; reason?: string },
  ) {
    if (!fromAuthUserId) throw new BadRequestException('x-actor-id header required');
    if (!body.toAuthUserId) throw new BadRequestException('toAuthUserId is required');
    const result = await this.economy.transferTokens({
      fromAuthUserId,
      toAuthUserId: body.toAuthUserId,
      amount: body.amount,
      note: body.note,
      reason: body.reason,
    });
    return { status: 'ok', ...result };
  }

  @Post('marketplace/publication-fee')
  @ApiOperation({ summary: 'Cobra la tarifa de publicación al poner ítem en venta o puja. Idempotente por listingRef.' })
  async recordPublicationFee(
    @Headers('x-system-api-key') xSystemApiKey: string,
    @Headers('x-service-token') xServiceToken: string,
    @Body() body: PublicationFeeDto,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const result = await this.economy.recordPublicationFee({
      authUserId: body.authUserId,
      priceCop: body.priceCop,
      listingRef: body.listingRef,
      listingType: body.listingType,
      metadata: body.metadata,
    });
    return { status: 'ok', ...result };
  }

  @Post('marketplace/commission')
  @ApiOperation({ summary: 'Cobra comisión de plataforma al vendedor cuando una venta se completa. Idempotente por offerId.' })
  async chargeMarketplaceCommission(
    @Headers('x-system-api-key') xSystemApiKey: string,
    @Headers('x-service-token') xServiceToken: string,
    @Body() body: MarketplaceCommissionDto,
  ) {
    this.assertInternalAuth(xSystemApiKey, xServiceToken);
    const result = await this.economy.chargeMarketplaceCommission({
      authUserId: body.authUserId,
      saleAmountCop: body.saleAmountCop,
      offerId: body.offerId,
      metadata: body.metadata,
    });
    return { status: 'ok', ...result };
  }
}
