import { BadRequestException, Body, Controller, Delete, Get, Logger, NotFoundException, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { CreateOfferDto, OffersService, RespondOfferDto } from './offers.service';

@Controller('offers')
export class OffersController {
  private readonly logger = new Logger(OffersController.name);

  constructor(private readonly offersService: OffersService) {}

  private resolveActorId(req: Request): string {
    return resolveActorIdFromRequest(req, this.logger, 'offers');
  }

  /**
   * GET /trading/offers/my-offers
   * Obtener mis ofertas (como comprador/intercambiador)
   */
  @Get('my-offers')
  async getMyOffers(@Req() req: Request, @Query('status') status?: string) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[offers] 📥 /my-offers GET - actorId=${actorId}`);
    return {
      data: await this.offersService.getMyOffers(actorId, status as any),
    };
  }

  /**
   * GET /trading/offers/received
   * Obtener ofertas recibidas (como vendedor)
   */
  @Get('received')
  async getReceivedOffers(@Req() req: Request, @Query('status') status?: string) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[offers] 📥 /received GET - actorId=${actorId}`);
    return {
      data: await this.offersService.getOffersReceived(actorId, status as any),
    };
  }

  /**
   * GET /trading/offers/:id
   * Obtener detalles de una oferta
   */
  @Get(':id')
  async getById(@Param('id') id: string, @Req() req: Request) {
    const actorId = this.resolveActorId(req);
    const offer = await this.offersService.getOfferById(id, actorId);
    if (!offer) {
      throw new NotFoundException('Offer not found');
    }
    return offer;
  }

  /**
   * POST /trading/offers
   * Crear nueva oferta (EXCHANGE, PURCHASE, BID)
   */
  @Post()
  async create(@Req() req: Request, @Body() dto: CreateOfferDto) {
    const actorId = this.resolveActorId(req);
    return await this.offersService.createOffer({ ...dto, fromUserId: actorId });
  }

  /**
   * PATCH /trading/offers/:id/respond
   * Responder a oferta (aceptar/rechazar)
   */
  @Patch(':id/respond')
  async respond(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: RespondOfferDto
  ) {
    const actorId = this.resolveActorId(req);

    if (!id) {
      throw new BadRequestException('offerId is required');
    }

    if (!dto?.status || !['ACCEPTED', 'REJECTED'].includes(dto.status)) {
      throw new BadRequestException(`Invalid status: ${dto?.status}. Must be ACCEPTED or REJECTED`);
    }

    this.logger.log(`[offers] 📥 /respond PATCH - offerId=${id}, actorId=${actorId}`);
    return await this.offersService.respondToOffer(id, actorId, dto);
  }

  /**
   * DELETE /trading/offers/:id
   * Cancelar mi oferta
   */
  @Delete(':id')
  async cancel(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return await this.offersService.cancelOffer(id, actorId);
  }

  /**
   * GET /trading/offers/stats/:userId
   * Obtener estadísticas de ofertas
   */
  @Get('stats/me')
  async getStats(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return await this.offersService.getOfferStats(actorId);
  }
}
