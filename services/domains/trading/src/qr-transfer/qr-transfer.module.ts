import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { QrTransferController } from './qr-transfer.controller';
import { QrTransferService } from './qr-transfer.service';

@Module({
  controllers: [QrTransferController],
  providers: [QrTransferService, PrismaService],
  exports: [QrTransferService],
})
export class QrTransferModule {}
