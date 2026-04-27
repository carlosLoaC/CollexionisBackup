import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';
import { ClansController } from './clans.controller';
import { ClansService } from './clans.service';

@Module({
  controllers: [ClansController],
  providers: [ClansService, PrismaService, RateLimiterService],
  exports: [ClansService],
})
export class ClansModule {}
