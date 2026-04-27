import { TradingResponseDto, TradingStatsDto } from '@collexionis/lib/dtos';
import { BadRequestException, Controller, Get, Logger, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { MatchService } from './match.service';

@ApiTags('Trading & Match')
@Controller('match')
export class MatchController {
  private readonly logger = new Logger(MatchController.name);
  private readonly allowedStatuses = new Set(['ForSale', 'ForTrade', 'ForAuction']);

  constructor(private readonly matchService: MatchService) {}

  @Get('trading')
  @ApiOperation({
    summary: 'Obtener items disponibles en trading',
    description:
      'Devuelve todos los items con Status ForSale, ForTrade o ForAuction, excluyendo los del usuario actual',
  })
  @ApiQuery({ name: 'status', required: false, enum: ['ForSale', 'ForTrade', 'ForAuction'], isArray: true })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiQuery({ name: 'offset', required: false, type: Number, example: 0 })
  @ApiResponse({ status: 200, type: TradingResponseDto })
  async getTrading(
    @Req() req: Request,
    @Query('status') status?: string | string[],
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ): Promise<TradingResponseDto> {
    const actorId = resolveActorIdFromRequest(req, this.logger, 'trading.match.getTrading');

    this.logger.log(`[trading] 📥 /trading/trading GET - actorId=${actorId}`);

    // Parsear status si viene como string
    let statusArray: ('ForSale' | 'ForTrade' | 'ForAuction')[] | undefined;
    if (status) {
      const provided = (Array.isArray(status) ? status : [status]).map((entry) => String(entry || '').trim());
      if (provided.some((entry) => !this.allowedStatuses.has(entry))) {
        throw new BadRequestException('Invalid status. Allowed values: ForSale, ForTrade, ForAuction');
      }
      statusArray = provided as ('ForSale' | 'ForTrade' | 'ForAuction')[];
    }

    const parsedLimitRaw = limit ? parseInt(limit, 10) : undefined;
    const parsedOffsetRaw = offset ? parseInt(offset, 10) : undefined;

    if (typeof parsedLimitRaw === 'number' && (Number.isNaN(parsedLimitRaw) || parsedLimitRaw < 1)) {
      throw new BadRequestException('limit must be a positive integer');
    }
    if (typeof parsedOffsetRaw === 'number' && (Number.isNaN(parsedOffsetRaw) || parsedOffsetRaw < 0)) {
      throw new BadRequestException('offset must be a non-negative integer');
    }

    const parsedLimit = typeof parsedLimitRaw === 'number' ? Math.min(parsedLimitRaw, 100) : undefined;
    const parsedOffset = typeof parsedOffsetRaw === 'number' ? Math.min(parsedOffsetRaw, 100000) : undefined;

    this.logger.log(`[trading] 📤 Calling matchService.getTrading with:`, {
      actorId,
      status: statusArray || ['ForSale', 'ForTrade', 'ForAuction'],
      limit: parsedLimit,
      offset: parsedOffset,
    });

    const result = await this.matchService.getTrading(actorId, {
      status: statusArray,
      limit: parsedLimit,
      offset: parsedOffset,
    });

    this.logger.log(
      `[trading] 📊 /trading/trading result: total=${result.total} items=${result.items.length} actorId=${actorId}`,
    );

    if (result.items.length === 0) {
      this.logger.warn(
        `[trading] ⚠️  No items found. Possible reasons: no listings with ForSale/ForTrade/ForAuction, or all belong to actorId=${actorId}`
      );
    }

    return {
      items: result.items,
      total: result.total,
    };
  }

  @Get('recommendations')
  @ApiOperation({
    summary: 'Obtener recomendaciones personalizadas con matching inteligente',
    description:
      'Devuelve items de trading con flags needsItem y mutualMatch basados en el inventario del usuario. ' +
      'needsItem = usuario no tiene el item | mutualMatch = trade match bilateral detectado. ' +
      'Items ordenados por: mutualMatch > needsItem > fecha',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiQuery({ name: 'offset', required: false, type: Number, example: 0 })
  @ApiQuery({
    name: 'onlyMatches',
    required: false,
    type: Boolean,
    description: 'Solo devolver items con needsItem o mutualMatch = true',
  })
  @ApiResponse({ status: 200, type: TradingResponseDto })
  async getRecommendations(
    @Req() req: Request,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('onlyMatches') onlyMatches?: string,
  ): Promise<TradingResponseDto> {
    const actorId = resolveActorIdFromRequest(req, this.logger, 'trading.match.getRecommendations');

    const parsedLimitRaw = limit ? parseInt(limit, 10) : undefined;
    const parsedOffsetRaw = offset ? parseInt(offset, 10) : undefined;
    if (typeof parsedLimitRaw === 'number' && (Number.isNaN(parsedLimitRaw) || parsedLimitRaw < 1)) {
      throw new BadRequestException('limit must be a positive integer');
    }
    if (typeof parsedOffsetRaw === 'number' && (Number.isNaN(parsedOffsetRaw) || parsedOffsetRaw < 0)) {
      throw new BadRequestException('offset must be a non-negative integer');
    }

    const result = await this.matchService.getRecommendations(actorId, {
      limit: typeof parsedLimitRaw === 'number' ? Math.min(parsedLimitRaw, 100) : undefined,
      offset: typeof parsedOffsetRaw === 'number' ? Math.min(parsedOffsetRaw, 100000) : undefined,
      onlyMatches: onlyMatches === 'true',
    });

    if (process.env.NODE_ENV === 'development') {
      this.logger.log(
        `[dev] trading recs actorId=${actorId} total=${result.total} items=${result.items.length}`,
      );
    }

    return {
      items: result.items,
      total: result.total,
      stats: result.stats,
    };
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Obtener estadísticas de trading',
    description: 'Devuelve conteos de items por status (ForSale, ForTrade, ForAuction)',
  })
  @ApiResponse({ status: 200, type: TradingStatsDto })
  async getTradingStats(): Promise<TradingStatsDto> {
    return this.matchService.getTradingStats();
  }
}
