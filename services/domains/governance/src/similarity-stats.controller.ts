import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SimilarityStatsResponse, SimilarityStatsService } from './similarity-stats.service';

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

function assertAdminActor(actorId: string, authorization: string): void {
  const resolvedActorId = String(actorId || '').trim();
  const resolvedAuthorization = String(authorization || '').trim();
  if (!resolvedAuthorization) throw new UnauthorizedException('Authorization header required');
  if (!resolvedActorId || !UUID_REGEX.test(resolvedActorId)) {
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
  if (!roles.includes('SYSTEM') && !roles.includes('ADMIN')) {
    throw new UnauthorizedException('Similarity stats requires SYSTEM or ADMIN role');
  }
}

@ApiTags('similarity-stats')
@Controller('governance/similarity')
export class SimilarityStatsController {
  constructor(private readonly service: SimilarityStatsService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Aggregate suggestionStatus counts across all 6 wiki entity types' })
  async stats(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<SimilarityStatsResponse> {
    assertAdminActor(actorId, authorization);
    return this.service.getStats();
  }
}
