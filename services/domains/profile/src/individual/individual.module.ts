import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ProfileInternalAuthGuard } from '../guards/profile-internal-auth.guard';
import { ProfileInternalAuthService } from '../profile-internal-auth.service';
import { PrismaService } from '../prisma.service';
import { IndividualController } from './individual.controller';
import { IndividualService } from './individual.service';

@Module({
  imports: [HttpModule],
  controllers: [IndividualController],
  providers: [IndividualService, PrismaService, ProfileInternalAuthService, ProfileInternalAuthGuard],
  exports: [IndividualService],
})
export class IndividualModule {}
