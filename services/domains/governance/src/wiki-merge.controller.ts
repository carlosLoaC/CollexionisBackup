import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { WikiMergeService, MergeableEntityType, MergePreview, MergeResult } from './wiki-merge.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_ENTITY_TYPES: MergeableEntityType[] = [
  'PUBLISHER',
  'COLLECTION_TYPE',
  'COLLECTION_TAG',
  'COLLECTION',
  'ITEM',
  'ITEM_VERSION',
];

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function assertAdminActor(actorId: string, authorization: string): string {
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
  if (tokenActorId && tokenActorId !== resolvedActorId) {
    throw new UnauthorizedException('Actor identity mismatch between token and x-actor-id');
  }
  const roles = Array.isArray(payload.roles) ? (payload.roles as unknown[]).map(String) : [];
  const isSystem = roles.includes('SYSTEM') || roles.includes('ADMIN');
  if (!isSystem) throw new UnauthorizedException('Merge endpoint requires SYSTEM or ADMIN role');
  return resolvedActorId;
}

function assertBody(body: any): {
  entityType: MergeableEntityType;
  sourceId: string;
  canonicalId: string;
  reason: string | null;
} {
  const entityType = String(body?.entityType || '').trim().toUpperCase() as MergeableEntityType;
  const sourceId = String(body?.sourceId || '').trim();
  const canonicalId = String(body?.canonicalId || '').trim();
  const reason = body?.reason != null ? String(body.reason).trim() || null : null;
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    throw new BadRequestException(
      `entityType must be one of: ${VALID_ENTITY_TYPES.join(', ')}`,
    );
  }
  if (!UUID_REGEX.test(sourceId)) throw new BadRequestException('sourceId must be a UUID');
  if (!UUID_REGEX.test(canonicalId)) throw new BadRequestException('canonicalId must be a UUID');
  return { entityType, sourceId, canonicalId, reason };
}

@ApiTags('wiki-merge')
@Controller('governance/merge')
export class WikiMergeController {
  private readonly logger = new Logger(WikiMergeController.name);

  constructor(private readonly service: WikiMergeService) {}

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Preview the impact of merging a wiki entity into its canonical counterpart',
    description:
      'Returns counts of rows that would be redirected per child table. Does not mutate anything.',
  })
  @ApiResponse({ status: 200 })
  async preview(
    @Body() body: unknown,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<MergePreview> {
    assertAdminActor(actorId, authorization);
    const { entityType, sourceId, canonicalId } = assertBody(body);
    return this.service.preview(entityType, sourceId, canonicalId);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Execute a wiki-entity merge (sourceId → canonicalId)',
    description:
      'Redirects every reference from sourceId to canonicalId in a single transaction. Marks source as MERGED. Writes an AdminActionAudit row.',
  })
  @ApiResponse({ status: 200 })
  async execute(
    @Body() body: unknown,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<MergeResult> {
    const adminActorId = assertAdminActor(actorId, authorization);
    const { entityType, sourceId, canonicalId, reason } = assertBody(body);
    return this.service.execute(entityType, sourceId, canonicalId, adminActorId, reason);
  }
}
