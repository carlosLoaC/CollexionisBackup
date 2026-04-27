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
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { EconomyService } from './economy.service';

const ACHIEVEMENT_CODES = [
  'PIONNER',
  'WIKI_FIRST_EDIT',
  'WIKI_TEN_APPROVED',
  'SUGGESTIONS_FIRST',
  'SUGGESTIONS_TEN_APPROVED',
  'INVENTORY_FIRST_ITEM',
  'INVENTORY_TEN_ITEMS',
  'TRADING_FIRST_COMPLETED',
] as const;

const CONSUMPTION_REASONS = [
  'CONSUMPTION_ADVISOR_MATCH',
  'CONSUMPTION_AGENT_MATCH',
  'CONSUMPTION_MARKETPLACE_LIST',
] as const;

class RecordConsumptionDto {
  @IsString() @MaxLength(128)
  authUserId!: string;

  @IsString() @MaxLength(64)
  operation!: string;

  @IsEnum(CONSUMPTION_REASONS)
  reason!: (typeof CONSUMPTION_REASONS)[number];

  @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000)
  rarityScore!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  supplyRatio!: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(1)
  visibilityRatio!: number;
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

  @IsOptional()
  grantNow?: boolean;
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
      },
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
}
