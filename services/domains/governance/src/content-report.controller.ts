import { ContentReportResponseDto, CreateContentReportDto } from '@collexionis/lib/dtos';
import {
  ContentReportEntityType,
  ContentReportReason,
  ContentReportStatus,
} from '@collexionis/lib/enums';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Logger,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ContentReportService } from './content-report.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function assertAuthorizedActor(actorId: string, authorization: string): string {
  const resolvedActorId = String(actorId || '').trim();
  const resolvedAuthorization = String(authorization || '').trim();
  if (!resolvedAuthorization) throw new UnauthorizedException('Authorization header required');
  if (!resolvedActorId) throw new UnauthorizedException('X-Actor-Id header required');
  if (!UUID_REGEX.test(resolvedActorId)) {
    throw new UnauthorizedException('X-Actor-Id header must be a valid UUID');
  }
  const bearerMatch = resolvedAuthorization.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch?.[1]) throw new UnauthorizedException('Authorization header must be a Bearer token');
  const payload = decodeJwtPayload(bearerMatch[1].trim());
  if (!payload) throw new UnauthorizedException('Invalid JWT payload');
  const tokenActorId = String(payload.activeActorId || payload.actorId || '').trim();
  if (tokenActorId) {
    if (!UUID_REGEX.test(tokenActorId)) throw new UnauthorizedException('JWT actor claim is invalid');
    if (tokenActorId !== resolvedActorId) {
      throw new UnauthorizedException('Actor identity mismatch between token and x-actor-id');
    }
  }
  return resolvedActorId;
}

@ApiTags('content-reports')
@Controller('governance/reports')
export class ContentReportController {
  private readonly logger = new Logger(ContentReportController.name);

  constructor(private readonly service: ContentReportService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a content report (or co-sign an existing one)' })
  @ApiResponse({ status: 201, type: ContentReportResponseDto })
  async create(
    @Body() dto: CreateContentReportDto,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<ContentReportResponseDto> {
    const resolvedActorId = assertAuthorizedActor(actorId, authorization);
    return this.service.create(dto, resolvedActorId);
  }

  @Get()
  @ApiOperation({ summary: 'List content reports' })
  @ApiQuery({ name: 'EntityType', enum: ContentReportEntityType, required: false })
  @ApiQuery({ name: 'EntityId', required: false })
  @ApiQuery({ name: 'Status', enum: ContentReportStatus, required: false })
  @ApiQuery({ name: 'Mine', required: false })
  @ApiQuery({ name: 'Limit', required: false })
  @ApiQuery({ name: 'Offset', required: false })
  async list(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
    @Query('EntityType') entityType?: ContentReportEntityType,
    @Query('EntityId') entityId?: string,
    @Query('Status') status?: ContentReportStatus,
    @Query('Mine') mine?: string,
    @Query('Limit') limit?: string,
    @Query('Offset') offset?: string,
  ) {
    const resolvedActorId = assertAuthorizedActor(actorId, authorization);
    const isMine = String(mine || '').trim() === '1' || String(mine || '').trim().toLowerCase() === 'true';
    return this.service.list({
      entityType,
      entityId,
      status,
      reporterActorId: isMine ? resolvedActorId : undefined,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a content report by id' })
  async findById(
    @Param('id') id: string,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<ContentReportResponseDto> {
    assertAuthorizedActor(actorId, authorization);
    return this.service.findById(id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a report (only by original reporter, before any co-sign)' })
  async cancel(
    @Param('id') id: string,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<ContentReportResponseDto> {
    const resolvedActorId = assertAuthorizedActor(actorId, authorization);
    return this.service.cancel(id, resolvedActorId);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Resolve a report (admin / expert decision)' })
  async resolve(
    @Param('id') id: string,
    @Body() body: { decision: 'RESOLVED_VALID' | 'RESOLVED_INVALID'; notes?: string },
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<ContentReportResponseDto> {
    const resolvedActorId = assertAuthorizedActor(actorId, authorization);
    const decision = String(body?.decision || '').trim();
    if (decision !== 'RESOLVED_VALID' && decision !== 'RESOLVED_INVALID') {
      throw new BadRequestException('decision must be RESOLVED_VALID or RESOLVED_INVALID');
    }
    return this.service.resolve(
      id,
      decision as ContentReportStatus.RESOLVED_VALID | ContentReportStatus.RESOLVED_INVALID,
      resolvedActorId,
      body?.notes,
    );
  }
}
