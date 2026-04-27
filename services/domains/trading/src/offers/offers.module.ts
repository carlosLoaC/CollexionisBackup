import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { TransactionsModule } from '../transactions/transactions.module';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';

@Module({
  imports: [TransactionsModule],
  controllers: [OffersController],
  providers: [OffersService, PrismaService],
  exports: [OffersService],
})
export class OffersModule {}
