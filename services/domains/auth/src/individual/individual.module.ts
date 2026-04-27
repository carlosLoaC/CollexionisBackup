import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { ActorOrchestrationService } from '../actor/actor-orchestration.service';
import { BreachNotificationService } from '../admin/breach-notification.service';
import { AuditLoggingService } from '../audit-logging.service';
import { PrismaService } from '../prisma.service';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { SupabaseService } from '../supabase.service';
import { ComplianceAdminService } from './compliance-admin.service';
import { ConsentService } from './consent.service';
import { DataExportService } from './data-export.service';
import { DeletionService } from './deletion.service';
import { IndividualController } from './individual.controller';
import { IndividualService } from './individual.service';
import { LoginTrackingService } from './login-tracking.service';

@Module({
  imports: [
    ConfigModule,
    HttpModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  controllers: [IndividualController],
  providers: [
    IndividualService,
    SupabaseService,
    PrismaService,
    ActorOrchestrationService,
    JwtStrategy,
    AuditLoggingService,
    BreachNotificationService,
    ComplianceAdminService,
    ConsentService,
    DataExportService,
    DeletionService,
    LoginTrackingService,
  ],
  exports: [
    IndividualService,
    AuditLoggingService,
    BreachNotificationService,
    ComplianceAdminService,
    ConsentService,
    DataExportService,
    DeletionService,
    LoginTrackingService,
  ],
})
export class IndividualModule {}
