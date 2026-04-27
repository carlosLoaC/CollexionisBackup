import { Body, Controller, Delete, Get, Logger, Param, Patch, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { CreateGiftDto, GiftsService, RespondGiftDto } from './gifts.service';

@Controller('gifts')
export class GiftsController {
  private readonly logger = new Logger(GiftsController.name);

  constructor(private readonly giftsService: GiftsService) {}

  private resolveActorId(req: Request): string {
    return resolveActorIdFromRequest(req, this.logger, 'gifts');
  }

  /**
   * GET /trading/gifts/sent
   * Obtener regalos que envié
   */
  @Get('sent')
  async getGiftsSent(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return {
      data: await this.giftsService.getGiftsSent(actorId),
    };
  }

  /**
   * GET /trading/gifts/received
   * Obtener regalos que recibí
   */
  @Get('received')
  async getGiftsReceived(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return {
      data: await this.giftsService.getGiftsReceived(actorId),
    };
  }

  /**
   * GET /trading/gifts/stats
   * Obtener estadísticas de regalos
   */
  @Get('stats')
  async getGiftStats(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return await this.giftsService.getGiftStats(actorId);
  }

  /**
   * POST /trading/gifts
   * Enviar regalo a un amigo
   */
  @Post()
  async sendGift(@Req() req: Request, @Body() dto: CreateGiftDto) {
    const actorId = this.resolveActorId(req);
    return await this.giftsService.sendGift({ ...dto, userId: actorId });
  }

  /**
   * PATCH /trading/gifts/:id/respond
   * Responder a regalo (aceptar/rechazar)
   */
  @Patch(':id/respond')
  async respond(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: RespondGiftDto
  ) {
    const actorId = this.resolveActorId(req);
    return await this.giftsService.respondToGift(id, actorId, dto);
  }

  /**
   * DELETE /trading/gifts/:id
   * Cancelar regalo enviado
   */
  @Delete(':id')
  async cancelGift(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    await this.giftsService.cancelGift(id, actorId);
    return { success: true };
  }
}
