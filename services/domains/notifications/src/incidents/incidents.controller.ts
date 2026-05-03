import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Ip,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CreateIncidentInput,
  IncidentsService,
  IncidentSeverity,
  ClientPlatformInput,
} from './incidents.service';

const VALID_PLATFORMS: ClientPlatformInput[] = [
  'MOBILE_ANDROID',
  'MOBILE_IOS',
  'WEB',
  'UNKNOWN',
];
const VALID_SEVERITY: IncidentSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface IncidentBody {
  tabKey?: string;
  message?: string;
  endpoint?: string;
  errorCode?: string;
  statusCode?: number;
  stack?: string;
  context?: Record<string, unknown>;
  platform?: string;
  appVersion?: string;
  buildNumber?: string;
  osVersion?: string;
  deviceModel?: string;
  locale?: string;
  countryCode?: string;
  userAgent?: string;
  traceId?: string;
  severity?: string;
}

@ApiTags('incidents')
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Post('client-report')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Submit client-side incident report (mobile/web users)',
    description:
      'Anonymous-friendly endpoint. If the requester is authenticated (x-actor-id) it is correlated with the actor; otherwise it is stored as anonymous.',
  })
  @ApiResponse({ status: 202, description: 'Incident accepted' })
  async clientReport(
    @Body() body: IncidentBody,
    @Headers('x-actor-id') actorIdHeader: string | undefined,
    @Headers('x-auth-user-id') authUserIdHeader: string | undefined,
    @Headers('user-agent') userAgentHeader: string | undefined,
    @Ip() ip: string | undefined,
  ): Promise<{ id: string; success: true }> {
    const tabKey = String(body?.tabKey || '').trim();
    const message = String(body?.message || '').trim();
    if (!tabKey) throw new BadRequestException('tabKey is required');
    if (!message) throw new BadRequestException('message is required');

    const platform = (body?.platform || '').toUpperCase() as ClientPlatformInput;
    const severity = (body?.severity || '').toUpperCase() as IncidentSeverity;

    const actorId =
      actorIdHeader && UUID_REGEX.test(actorIdHeader.trim()) ? actorIdHeader.trim() : null;
    const authUserId =
      authUserIdHeader && UUID_REGEX.test(authUserIdHeader.trim())
        ? authUserIdHeader.trim()
        : null;

    const input: CreateIncidentInput = {
      tabKey,
      message,
      endpoint: body?.endpoint ?? null,
      errorCode: body?.errorCode ?? null,
      statusCode:
        typeof body?.statusCode === 'number' && Number.isFinite(body.statusCode)
          ? body.statusCode
          : null,
      stack: body?.stack ?? null,
      context: body?.context ?? null,
      platform: VALID_PLATFORMS.includes(platform) ? platform : 'UNKNOWN',
      appVersion: body?.appVersion ?? null,
      buildNumber: body?.buildNumber ?? null,
      osVersion: body?.osVersion ?? null,
      deviceModel: body?.deviceModel ?? null,
      locale: body?.locale ?? null,
      countryCode: body?.countryCode ?? null,
      userAgent: body?.userAgent ?? userAgentHeader ?? null,
      traceId: body?.traceId ?? null,
      severity: VALID_SEVERITY.includes(severity) ? severity : 'MEDIUM',
      actorId,
      authUserId,
      reportedFromIp: ip ?? null,
    };

    const result = await this.incidents.createIncident(input);
    return { id: result.id, success: true };
  }
}
