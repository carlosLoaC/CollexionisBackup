import { Module } from '@nestjs/common';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { ProfileInternalAuthService } from '../profile-internal-auth.service';
import { PrismaService } from '../prisma.service';
import { AchievementController } from './achievement.controller';
import { AchievementService } from './achievement.service';

@Module({
  controllers: [AchievementController],
  providers: [AchievementService, PrismaService, ProfileInternalAuthService, ProfileInternalAuthGuard],
  exports: [AchievementService],
})
export class AchievementModule {}
