import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { TradingGift } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

export interface CreateGiftDto {
  userId: string;
  recipientId: string;
  message?: string;
  assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  assetRecordId: string;
}

export interface RespondGiftDto {
  status: 'ACCEPTED' | 'REJECTED';
  message?: string;
}

@Injectable()
export class GiftsService {
  constructor(private readonly prisma: PrismaService) {}
  /**
   * Enviar regalo
   */
  async sendGift(dto: CreateGiftDto): Promise<TradingGift> {
    if (dto.userId === dto.recipientId) {
      throw new BadRequestException('Cannot send gift to yourself');
    }
    if (!dto.assetType || !dto.assetRecordId) {
      throw new BadRequestException('assetType and assetRecordId are required');
    }
    const validAssetTypes = ['USER_COLLECTION', 'USER_ITEM', 'USER_ITEM_VERSION'];
    if (!validAssetTypes.includes(dto.assetType)) {
      throw new BadRequestException(`Invalid assetType: ${dto.assetType}`);
    }

    // Verificar que el usuario sea amigo del recipiente
    const isFriend = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { FromUserId: dto.userId, ToUserId: dto.recipientId, Status: 'ACCEPTED' },
          { FromUserId: dto.recipientId, ToUserId: dto.userId, Status: 'ACCEPTED' },
        ],
      },
    });

    if (!isFriend) {
      throw new ForbiddenException('Can only send gifts to friends');
    }

    return this.prisma.tradingGift.create({
      data: {
        FromUserId: dto.userId,
        ToUserId: dto.recipientId,
        Message: dto.message,
        Status: 'PENDING',
        AssetType: dto.assetType as any,
        AssetRecordId: dto.assetRecordId,
      },
    });
  }

  /**
   * Obtener regalos enviados por mí
   */
  async getGiftsSent(userId: string) {
    return this.prisma.tradingGift.findMany({
      where: { FromUserId: userId },
      orderBy: { CreatedAt: 'desc' },
    });
  }

  /**
   * Obtener regalos recibidos
   */
  async getGiftsReceived(userId: string) {
    return this.prisma.tradingGift.findMany({
      where: { ToUserId: userId },
      orderBy: { CreatedAt: 'desc' },
    });
  }

  /**
   * Responder a regalo
   */
  async respondToGift(id: string, userId: string, dto: RespondGiftDto): Promise<TradingGift> {
    const gift = await this.prisma.tradingGift.findUnique({
      where: { Id: id },
    });

    if (!gift) {
      throw new NotFoundException('Gift not found');
    }

    if (gift.ToUserId !== userId) {
      throw new ForbiddenException('Unauthorized - you are not the recipient');
    }

    if (gift.Status !== 'PENDING') {
      throw new BadRequestException('Can only respond to pending gifts');
    }

    return this.prisma.tradingGift.update({
      where: { Id: id },
      data: {
        Status: dto.status,
        Message: dto.message || null,
      },
    });
  }

  /**
   * Cancelar regalo enviado
   */
  async cancelGift(id: string, userId: string): Promise<void> {
    const gift = await this.prisma.tradingGift.findUnique({
      where: { Id: id },
    });

    if (!gift) {
      throw new NotFoundException('Gift not found');
    }

    if (gift.FromUserId !== userId) {
      throw new ForbiddenException('Unauthorized - you did not send this gift');
    }

    if (gift.Status !== 'PENDING') {
      throw new BadRequestException('Can only cancel pending gifts');
    }

    await this.prisma.tradingGift.delete({
      where: { Id: id },
    });
  }

  /**
   * Obtener estadísticas de regalos
   */
  async getGiftStats(userId: string) {
    const [sent, received] = await Promise.all([
      this.prisma.tradingGift.groupBy({
        by: ['Status'],
        where: { FromUserId: userId },
        _count: true,
      }),
      this.prisma.tradingGift.groupBy({
        by: ['Status'],
        where: { ToUserId: userId },
        _count: true,
      }),
    ]);

    return { sent, received };
  }
}
