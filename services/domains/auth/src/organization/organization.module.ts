import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ActorOrchestrationService } from '../actor/actor-orchestration.service';
import { PrismaService } from '../prisma.service';
import { SupabaseService } from '../supabase.service';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';

@Module({
  imports: [ConfigModule, HttpModule],
  controllers: [OrganizationController],
  providers: [OrganizationService, SupabaseService, PrismaService, ActorOrchestrationService],
  exports: [OrganizationService],
})
export class OrganizationModule {}
