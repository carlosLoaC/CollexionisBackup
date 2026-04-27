import { Module } from '@nestjs/common';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { ProfileInternalAuthService } from '../profile-internal-auth.service';
import { PrismaService } from '../prisma.service';
import { ReputationController } from './reputation.controller';
import { ReputationService } from './reputation.service';

@Module({
  controllers: [ReputationController],
  providers: [ReputationService, PrismaService, ProfileInternalAuthService, ProfileInternalAuthGuard],
  exports: [ReputationService],
})
export class ReputationModule {}
