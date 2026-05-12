import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';

export type QrAssetType = 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';

export interface IssueQrDto {
  ownerId: string;
  assetType: QrAssetType;
  assetRecordId: string;
}

export interface IssuedQrToken {
  jti: string;
  ownerId: string;
  assetType: QrAssetType;
  assetRecordId: string;
  issuedAt: number;
  expiresAt: number;
  consumedAt?: number;
  consumedBy?: string;
}

export interface RedeemQrDto {
  scannerId: string;
  jti: string;
}

const TOKEN_TTL_MS = 120_000; // 2 minutes
const SWEEP_INTERVAL_MS = 30_000;
const MAX_TOKENS = 10_000;

@Injectable()
export class QrTransferService {
  private readonly logger = new Logger(QrTransferService.name);
  private readonly tokens = new Map<string, IssuedQrToken>();
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {
    this.sweepTimer = setInterval(() => this.sweepExpired(), SWEEP_INTERVAL_MS);
    if (typeof this.sweepTimer.unref === 'function') this.sweepTimer.unref();
  }

  private sweepExpired(): void {
    const now = Date.now();
    let removed = 0;
    for (const [jti, token] of this.tokens.entries()) {
      if (token.expiresAt <= now || (token.consumedAt && now - token.consumedAt > 60_000)) {
        this.tokens.delete(jti);
        removed++;
      }
    }
    if (removed > 0) this.logger.debug(`Swept ${removed} expired QR tokens`);
  }

  private async assertOwnsAsset(ownerId: string, assetType: QrAssetType, assetRecordId: string): Promise<void> {
    const where = { Id: assetRecordId, UserId: ownerId } as const;
    let found: unknown = null;
    if (assetType === 'USER_COLLECTION') {
      found = await this.prisma.userCollection.findFirst({ where });
    } else if (assetType === 'USER_ITEM') {
      found = await this.prisma.userItem.findFirst({ where });
    } else if (assetType === 'USER_ITEM_VERSION') {
      found = await this.prisma.userItemVersion.findFirst({ where });
    } else {
      throw new BadRequestException(`Invalid assetType: ${assetType}`);
    }
    if (!found) throw new ForbiddenException('You do not own this asset');
  }

  async issue(dto: IssueQrDto): Promise<{ jti: string; expiresAt: number; ttlMs: number }> {
    if (!dto.ownerId) throw new BadRequestException('ownerId is required');
    if (!dto.assetType || !dto.assetRecordId) {
      throw new BadRequestException('assetType and assetRecordId are required');
    }
    await this.assertOwnsAsset(dto.ownerId, dto.assetType, dto.assetRecordId);

    if (this.tokens.size >= MAX_TOKENS) this.sweepExpired();

    const now = Date.now();
    const jti = randomUUID();
    const token: IssuedQrToken = {
      jti,
      ownerId: dto.ownerId,
      assetType: dto.assetType,
      assetRecordId: dto.assetRecordId,
      issuedAt: now,
      expiresAt: now + TOKEN_TTL_MS,
    };
    this.tokens.set(jti, token);
    return { jti, expiresAt: token.expiresAt, ttlMs: TOKEN_TTL_MS };
  }

  async redeem(dto: RedeemQrDto) {
    if (!dto.scannerId) throw new BadRequestException('scannerId is required');
    if (!dto.jti) throw new BadRequestException('jti is required');

    const token = this.tokens.get(dto.jti);
    if (!token) throw new NotFoundException('QR token not found or already expired');
    const now = Date.now();
    if (token.consumedAt) throw new BadRequestException('QR already used');
    if (token.expiresAt <= now) {
      this.tokens.delete(dto.jti);
      throw new BadRequestException('QR token expired');
    }
    if (token.ownerId === dto.scannerId) {
      throw new BadRequestException('Cannot redeem your own QR');
    }

    // Re-verify the asset still belongs to the owner.
    await this.assertOwnsAsset(token.ownerId, token.assetType, token.assetRecordId);

    token.consumedAt = now;
    token.consumedBy = dto.scannerId;
    this.tokens.set(token.jti, token);

    // Create a TradingGift PENDING — same persistence pattern as gifts; QR replaces friendship gate.
    const gift = await this.prisma.tradingGift.create({
      data: {
        FromUserId: token.ownerId,
        ToUserId: dto.scannerId,
        Status: 'PENDING',
        Message: '[QR_TRANSFER]',
        AssetType: token.assetType as any,
        AssetRecordId: token.assetRecordId,
      },
    });

    return {
      gift,
      assetType: token.assetType,
      assetRecordId: token.assetRecordId,
      ownerId: token.ownerId,
    };
  }

  inspect(jti: string): IssuedQrToken | null {
    const token = this.tokens.get(jti);
    if (!token) return null;
    if (token.expiresAt <= Date.now()) {
      this.tokens.delete(jti);
      return null;
    }
    return token;
  }
}
