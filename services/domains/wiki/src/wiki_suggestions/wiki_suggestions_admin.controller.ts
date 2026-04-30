import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Headers,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UnauthorizedException,
} from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import {
    SuggestionEntityType,
    WikiSuggestionsAdminService,
} from './wiki_suggestions_admin.service';

function parseEntityType(value?: string): SuggestionEntityType | undefined {
  if (!value) return undefined;
  const supported: SuggestionEntityType[] = [
    'publisher',
    'collectionType',
    'collectionTag',
    'collection',
    'item',
    'itemVersion',
  ];
  if (!supported.includes(value as SuggestionEntityType)) {
    throw new BadRequestException(`Unsupported entityType: ${value}`);
  }
  return value as SuggestionEntityType;
}

function parseSuggestionStatus(value?: string): SuggestionStatus | undefined {
  if (!value) return undefined;
  if (!Object.values(SuggestionStatus).includes(value as SuggestionStatus)) {
    throw new BadRequestException(`Unsupported status: ${value}`);
  }
  return value as SuggestionStatus;
}

const UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertActorIdHeader(actorIdHeader?: string): string {
  const actorId = String(actorIdHeader || '').trim();
  if (!actorId) {
    throw new BadRequestException('x-actor-id header is required');
  }
  if (!UUID_V4_OR_V7_REGEX.test(actorId)) {
    throw new BadRequestException('x-actor-id must be a valid UUID');
  }
  return actorId;
}

@Controller('wiki/admin/suggestions')
export class WikiSuggestionsAdminController {
  constructor(private readonly adminService: WikiSuggestionsAdminService) {}

  private extractSourceIp(req?: Request): string | undefined {
    if (!req) return undefined;
    const forwardedFor = req.headers['x-forwarded-for'];
    const forwarded = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    const forwardedIp = String(forwarded || '')
      .split(',')[0]
      .trim();
    return forwardedIp || req.ip || req.socket?.remoteAddress || undefined;
  }

  private buildAccessContext(req?: Request & { correlationId?: string }) {
    const userAgent = req?.headers?.['user-agent'];
    return {
      correlationId: String(req?.correlationId || req?.headers?.['x-correlation-id'] || '').trim() || undefined,
      sourceIp: this.extractSourceIp(req),
      userAgent: Array.isArray(userAgent) ? userAgent[0] : String(userAgent || '').trim() || undefined,
    };
  }


  private async assertValidSystemKey(
    providedHeaders: {
      systemKey?: string;
      systemApiKey?: string;
      serviceToken?: string;
    },
    endpoint: string,
    req?: Request & { correlationId?: string },
  ): Promise<void> {
    const accessContext = this.buildAccessContext(req);
    const authorizedTokens = [
      process.env.SERVICE_SECRET,
      process.env.SERVICE_TOKEN_INTERNAL,
      process.env.SYSTEM_API_KEY,
    ]
      .filter((token): token is string => Boolean(token && token.trim()))
      .map((token) => token.trim());

    if (authorizedTokens.length === 0) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'SYSTEM_API_KEY_NOT_CONFIGURED',
        endpoint,
        ...accessContext,
      });
      throw new UnauthorizedException('SYSTEM_API_KEY not configured');
    }

    const providedTokens = [
      String(providedHeaders.systemKey || '').trim(),
      String(providedHeaders.systemApiKey || '').trim(),
      String(providedHeaders.serviceToken || '').trim(),
    ].filter(Boolean);

    const isTokenValid = (token: string): boolean => {
      for (const authorizedToken of authorizedTokens) {
        if (token.length !== authorizedToken.length) continue;
        try {
          if (timingSafeEqual(Buffer.from(token), Buffer.from(authorizedToken))) {
            return true;
          }
        } catch {
          continue;
        }
      }
      return false;
    };

    if (!providedTokens.some((token) => isTokenValid(token))) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'INVALID_SYSTEM_KEY',
        endpoint,
        ...accessContext,
        metadata: {
          hasSystemKeyHeader: Boolean(String(providedHeaders.systemKey || '').trim()),
          hasSystemApiKeyHeader: Boolean(String(providedHeaders.systemApiKey || '').trim()),
          hasServiceTokenHeader: Boolean(String(providedHeaders.serviceToken || '').trim()),
        },
      });
      throw new UnauthorizedException('Invalid system key');
    }
  }

  @Get()
  async list(
    @Headers('x-system-key') systemKey?: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Req() req?: Request & { correlationId?: string },
    @Query('entityType') entityType?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'list', req);
    return this.adminService.listSuggestions({
      entityType: parseEntityType(entityType),
      status: parseSuggestionStatus(status),
      query: q,
      page: Math.max(parseInt(page, 10) || 1, 1),
      limit: Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200),
    });
  }

  @Get(':entityType/:id')
  async getOne(
    @Headers('x-system-key') systemKey: string,
    @Param('entityType') entityType: string,
    @Param('id') id: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Req() req?: Request & { correlationId?: string },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'getOne', req);
    return this.adminService.getSuggestion(parseEntityType(entityType)!, id);
  }

  @Patch(':entityType/:id/approve')
  async approve(
    @Headers('x-system-key') systemKey: string,
    @Param('entityType') entityType: string,
    @Param('id') id: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Req() req?: Request & { correlationId?: string },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'approve', req);
    const resolvedActorId = assertActorIdHeader(actorIdHeader);
    if (!resolvedActorId) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: 'approve',
        entityType: parseEntityType(entityType),
        entityId: id,
        ...this.buildAccessContext(req),
      });
      throw new BadRequestException('actorId is required');
    }
    return this.adminService.approveSuggestion(parseEntityType(entityType)!, id, resolvedActorId);
  }

  @Patch(':entityType/:id/reject')
  async reject(
    @Headers('x-system-key') systemKey: string,
    @Param('entityType') entityType: string,
    @Param('id') id: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Body() body?: { reason?: string },
    @Req() req?: Request & { correlationId?: string },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'reject', req);
    const resolvedActorId = assertActorIdHeader(actorIdHeader);
    if (!resolvedActorId) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: 'reject',
        entityType: parseEntityType(entityType),
        entityId: id,
        ...this.buildAccessContext(req),
      });
      throw new BadRequestException('actorId is required');
    }
    if (!body?.reason) {
      throw new BadRequestException('reason is required');
    }
    return this.adminService.rejectSuggestion(parseEntityType(entityType)!, id, resolvedActorId, body.reason);
  }

  @Patch(':entityType/:id/recheck-similarity')
  async recheck(
    @Headers('x-system-key') systemKey: string,
    @Param('entityType') entityType: string,
    @Param('id') id: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Req() req?: Request & { correlationId?: string },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'recheck', req);
    const resolvedActorId = assertActorIdHeader(actorIdHeader);
    if (!resolvedActorId) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: 'recheck',
        entityType: parseEntityType(entityType),
        entityId: id,
        ...this.buildAccessContext(req),
      });
      throw new BadRequestException('actorId is required');
    }
    return this.adminService.recheckSimilarity(parseEntityType(entityType)!, id, resolvedActorId);
  }

  @Delete(':entityType/:id')
  async remove(
    @Headers('x-system-key') systemKey: string,
    @Param('entityType') entityType: string,
    @Param('id') id: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Query('hard') hard?: string,
    @Req() req?: Request & { correlationId?: string },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'remove', req);
    const resolvedActorId = assertActorIdHeader(actorIdHeader);
    if (!resolvedActorId) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: 'remove',
        entityType: parseEntityType(entityType),
        entityId: id,
        ...this.buildAccessContext(req),
      });
      throw new BadRequestException('actorId is required');
    }
    return this.adminService.deleteSuggestion(parseEntityType(entityType)!, id, resolvedActorId, hard === 'true');
  }

  @Post('purge')
  async purge(
    @Headers('x-system-key') systemKey?: string,
    @Headers('x-system-api-key') systemApiKey?: string,
    @Headers('x-service-token') serviceToken?: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Req() req?: Request & { correlationId?: string },
    @Body()
    body?: {
      entityTypes?: SuggestionEntityType[];
      statuses?: SuggestionStatus[];
      olderThanDays?: number;
      limit?: number;
    },
  ) {
    await this.assertValidSystemKey({ systemKey, systemApiKey, serviceToken }, 'purge', req);
    const resolvedActorId = assertActorIdHeader(actorIdHeader);
    if (!resolvedActorId) {
      await this.adminService.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: 'purge',
        ...this.buildAccessContext(req),
      });
      throw new BadRequestException('actorId is required');
    }
    return this.adminService.purgeSuggestions(body || {}, resolvedActorId);
  }
}
