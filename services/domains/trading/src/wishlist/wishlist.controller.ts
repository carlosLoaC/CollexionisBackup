import { Body, Controller, Delete, Get, Headers, Logger, Param, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { AddToWishlistDto, ProcessMarketTrackerInput, UpdateWishlistTrackerDto, WishlistService } from './wishlist.service';

@Controller('wishlist')
export class WishlistController {
  private readonly logger = new Logger(WishlistController.name);

  constructor(private readonly wishlistService: WishlistService) {}

  private resolveActorId(req: Request): string {
    return resolveActorIdFromRequest(req, this.logger, 'wishlist');
  }

  private assertValidSystemKey(systemKey?: string): void {
    const expectedSystemKey = String(process.env.SYSTEM_API_KEY || '').trim();
    if (!expectedSystemKey) {
      throw new UnauthorizedException('SYSTEM_API_KEY not configured');
    }

    if (!systemKey || systemKey !== expectedSystemKey) {
      throw new UnauthorizedException('Invalid system key');
    }
  }

  /**
   * GET /trading/wishlist
   * Obtener mi wishlist
   */
  @Get()
  async getMyWishlist(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return {
      data: await this.wishlistService.getMyWishlist(actorId),
    };
  }

  @Get('quota')
  async getMyWishlistQuota(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return await this.wishlistService.getQuota(actorId);
  }

  /**
   * GET /trading/wishlist/check/:targetType/:targetId
   * Verificar si target está en mi wishlist
   */
  @Get('check/:targetType/:targetId')
  async checkWishlistTarget(
    @Req() req: Request,
    @Param('targetType') targetType: string,
    @Param('targetId') targetId: string,
  ) {
    const actorId = this.resolveActorId(req);
    return {
      inWishlist: await this.wishlistService.isInWishlist(actorId, targetId, targetType),
    };
  }

  /**
   * GET /trading/wishlist/check/:itemId
   * Compatibilidad hacia atrás para items
   */
  @Get('check/:itemId')
  async checkWishlist(@Req() req: Request, @Param('itemId') itemId: string) {
    const actorId = this.resolveActorId(req);
    return {
      inWishlist: await this.wishlistService.isInWishlist(actorId, itemId, 'item'),
    };
  }

  /**
   * GET /trading/wishlist/target/:targetType/:targetId
   * Obtener usuarios con target en wishlist
   */
  @Get('target/:targetType/:targetId')
  async getUsersWithTarget(
    @Param('targetType') targetType: string,
    @Param('targetId') targetId: string,
  ) {
    return {
      data: await this.wishlistService.getUsersWithTargetInWishlist(targetId, targetType),
    };
  }

  /**
   * GET /trading/wishlist/item/:itemId
   * Compatibilidad hacia atrás para items
   */
  @Get('item/:itemId')
  async getUsersWithItem(@Param('itemId') itemId: string) {
    return {
      data: await this.wishlistService.getUsersWithTargetInWishlist(itemId, 'item'),
    };
  }

  /**
   * POST /trading/wishlist
   * Agregar a wishlist
   */
  @Post()
  async addToWishlist(@Req() req: Request, @Body() dto: AddToWishlistDto) {
    const actorId = this.resolveActorId(req);
    return await this.wishlistService.addToWishlist({ ...dto, actorId });
  }

  /**
   * PATCH /trading/wishlist/:id
   * Actualizar notas
   */
  @Patch(':id')
  async updateNotes(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: { notes: string }
  ) {
    const actorId = this.resolveActorId(req);
    return await this.wishlistService.updateNotes(id, actorId, dto.notes);
  }

  @Patch(':id/tracker')
  async updateTrackerConfig(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateWishlistTrackerDto,
  ) {
    const actorId = this.resolveActorId(req);
    return await this.wishlistService.updateTrackerConfig(id, actorId, dto);
  }

  @Post('internal/process-market-activation')
  async processMarketActivation(
    @Headers('x-system-key') systemKey: string,
    @Body() body: ProcessMarketTrackerInput,
  ) {
    this.assertValidSystemKey(systemKey);
    return await this.wishlistService.processMarketActivation(body);
  }

  /**
   * DELETE /trading/wishlist/:id
   * Remover de wishlist
   */
  @Delete(':id')
  async removeFromWishlist(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    await this.wishlistService.removeFromWishlist(id, actorId);
    return { success: true };
  }
}
