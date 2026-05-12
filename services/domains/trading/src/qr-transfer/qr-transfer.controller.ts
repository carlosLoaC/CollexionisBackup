import { Body, Controller, Get, Logger, Param, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { IssueQrDto, QrTransferService, RedeemQrDto } from './qr-transfer.service';

@Controller('qr-transfer')
export class QrTransferController {
  private readonly logger = new Logger(QrTransferController.name);

  constructor(private readonly qrTransferService: QrTransferService) {}

  private resolveActorId(req: Request): string {
    return resolveActorIdFromRequest(req, this.logger, 'qr-transfer');
  }

  /**
   * POST /trading/qr-transfer/issue
   * Owner emite un token efímero (TTL ~120s) ligado al asset que va a transferir.
   * El cliente lo renderiza como QR mientras esté visible. Single-use, single-replica memory.
   */
  @Post('issue')
  async issue(
    @Req() req: Request,
    @Body() dto: Omit<IssueQrDto, 'ownerId'>,
  ) {
    const actorId = this.resolveActorId(req);
    return await this.qrTransferService.issue({ ...dto, ownerId: actorId });
  }

  /**
   * POST /trading/qr-transfer/redeem
   * Receptor escanea el QR y envía el jti. Server crea TradingGift PENDING, mismo flujo de gifts.
   */
  @Post('redeem')
  async redeem(
    @Req() req: Request,
    @Body() dto: Omit<RedeemQrDto, 'scannerId'>,
  ) {
    const actorId = this.resolveActorId(req);
    return await this.qrTransferService.redeem({ ...dto, scannerId: actorId });
  }

  /**
   * GET /trading/qr-transfer/inspect/:jti
   * Owner puede consultar si su QR sigue vivo / ya fue consumido (para refresco UI).
   */
  @Get('inspect/:jti')
  inspect(@Req() req: Request, @Param('jti') jti: string) {
    this.resolveActorId(req); // require auth, no role check beyond existence
    const token = this.qrTransferService.inspect(jti);
    if (!token) return { alive: false };
    return {
      alive: true,
      consumed: Boolean(token.consumedAt),
      expiresAt: token.expiresAt,
      assetType: token.assetType,
      assetRecordId: token.assetRecordId,
    };
  }
}
