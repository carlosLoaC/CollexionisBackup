import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { GiftsController } from './gifts.controller';
import { GiftsService } from './gifts.service';

@Module({
  controllers: [GiftsController],
  providers: [GiftsService, PrismaService],
  exports: [GiftsService],
})
export class GiftsModule {}
