import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PrismaService } from './prisma.service';
import { PushTokenController } from './push-token.controller';
import { PushTokenService } from './push-token.service';
import { IncidentsController } from './incidents/incidents.controller';
import { IncidentsService } from './incidents/incidents.service';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
			expandVariables: true,
		}),
		ResilientHttpModule.forRoot(),
	],
	controllers: [HealthController, MetricsController, NotificationsController, PushTokenController, IncidentsController],
	providers: [PrismaService, NotificationsService, PushTokenService, IncidentsService],
})
export class AppModule {
	configure(consumer: MiddlewareConsumer) {
		consumer
			.apply(
				ExtractUserIdMiddleware,
				CorrelationIdMiddleware,
				SecurityHeadersMiddleware,
				AuditLoggingMiddleware,
				RateLimitMiddleware,
			)
			.forRoutes('*');
	}
}
