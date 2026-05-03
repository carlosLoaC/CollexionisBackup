import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export type ClientPlatformInput =
  | 'MOBILE_ANDROID'
  | 'MOBILE_IOS'
  | 'WEB'
  | 'UNKNOWN';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface CreateIncidentInput {
  tabKey: string;
  message: string;
  endpoint?: string | null;
  errorCode?: string | null;
  statusCode?: number | null;
  stack?: string | null;
  context?: Record<string, unknown> | null;
  platform?: ClientPlatformInput;
  appVersion?: string | null;
  buildNumber?: string | null;
  osVersion?: string | null;
  deviceModel?: string | null;
  locale?: string | null;
  countryCode?: string | null;
  userAgent?: string | null;
  traceId?: string | null;
  severity?: IncidentSeverity;
  actorId?: string | null;
  authUserId?: string | null;
  reportedFromIp?: string | null;
}

@Injectable()
export class IncidentsService {
  private readonly logger = new Logger('IncidentsService');

  constructor(private readonly prisma: PrismaService) {}

  private clip(value: string | null | undefined, max: number): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;
    return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
  }

  async createIncident(input: CreateIncidentInput): Promise<{ id: string }> {
    const tabKey = this.clip(input.tabKey, 80) ?? 'unknown';
    const message = this.clip(input.message, 2000) ?? 'Unknown error';

    const created = await (this.prisma as any).clientIncidentReport.create({
      data: {
        tabKey,
        message,
        endpoint: this.clip(input.endpoint, 255),
        errorCode: this.clip(input.errorCode, 80),
        statusCode:
          typeof input.statusCode === 'number' && Number.isFinite(input.statusCode)
            ? input.statusCode
            : null,
        stack: input.stack ? String(input.stack).slice(0, 8000) : null,
        context: input.context ?? undefined,
        platform: input.platform ?? 'UNKNOWN',
        appVersion: this.clip(input.appVersion, 40),
        buildNumber: this.clip(input.buildNumber, 40),
        osVersion: this.clip(input.osVersion, 80),
        deviceModel: this.clip(input.deviceModel, 120),
        locale: this.clip(input.locale, 10),
        countryCode: this.clip(input.countryCode, 2),
        userAgent: this.clip(input.userAgent, 500),
        traceId: this.clip(input.traceId, 80),
        severity: input.severity ?? 'MEDIUM',
        actorId: this.clip(input.actorId, 255),
        authUserId: this.clip(input.authUserId, 255),
        reportedFromIp: this.clip(input.reportedFromIp, 64),
      },
      select: { id: true },
    });

    this.logger.warn(
      `[client-incident] received id=${created.id} tab=${tabKey} severity=${input.severity ?? 'MEDIUM'} platform=${input.platform ?? 'UNKNOWN'} status=${input.statusCode ?? 'n/a'} msg="${message.slice(0, 160)}"`,
    );

    return { id: created.id };
  }
}
