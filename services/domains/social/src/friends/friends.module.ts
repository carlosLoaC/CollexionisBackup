import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';
import { FriendsController } from './friends.controller';
import { FriendsService } from './friends.service';

@Module({
  controllers: [FriendsController],
  providers: [FriendsService, PrismaService, RateLimiterService],
  exports: [FriendsService],
})
export class FriendsModule {}
