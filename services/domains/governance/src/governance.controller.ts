import {
    CreateGovernanceSuggestionDto,
    CreateGovernanceVoteDto,
    GovernanceSuggestionResponseDto,
} from '@collexionis/lib/dtos';
import { GovernanceEntityType, GovernanceSuggestionStatus } from '@collexionis/lib/enums';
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
import {
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { GovernanceSuggestionService } from './governance.service';

@ApiTags('suggestions')
@Controller('api/governance')
export class GovernanceSuggestionController {
  private readonly logger = new Logger(GovernanceSuggestionController.name);
  private readonly uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(private suggestionService: GovernanceSuggestionService) {}

  private decodeJwtPayload(token: string): Record<string, unknown> | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  private assertAuthorizedActorContext(actorId: string, authorization: string): string {
    const resolvedActorId = String(actorId || '').trim();
    const resolvedAuthorization = String(authorization || '').trim();
    if (!resolvedAuthorization) {
      throw new UnauthorizedException('Authorization header required');
    }
    if (!resolvedActorId) {
      throw new UnauthorizedException('X-Actor-Id header required');
    }
    if (!this.uuidRegex.test(resolvedActorId)) {
      throw new UnauthorizedException('X-Actor-Id header must be a valid UUID');
    }

    const bearerMatch = resolvedAuthorization.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch?.[1]) {
      throw new UnauthorizedException('Authorization header must be a Bearer token');
    }

    const payload = this.decodeJwtPayload(bearerMatch[1].trim());
    if (!payload) {
      throw new UnauthorizedException('Invalid JWT payload');
    }

    const tokenActorId = String(payload.activeActorId || payload.actorId || '').trim();
    if (tokenActorId) {
      if (!this.uuidRegex.test(tokenActorId)) {
        throw new UnauthorizedException('JWT actor claim is invalid');
      }
      if (tokenActorId !== resolvedActorId) {
        throw new UnauthorizedException('Actor identity mismatch between token and x-actor-id');
      }
    }

    return resolvedActorId;
  }

  // =========================================================================
  // SUGGESTIONS ENDPOINTS
  // =========================================================================

  @Post('suggestions')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Create a new suggestion',
    description: 'Create a suggestion for a change. Requires X-Actor-Id header with proposing user UUID.',
  })
  @ApiResponse({ status: 201, type: GovernanceSuggestionResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid suggestion data or missing header' })
  async createSuggestion(
    @Body() dto: CreateGovernanceSuggestionDto,
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<GovernanceSuggestionResponseDto> {
    const resolvedActorId = this.assertAuthorizedActorContext(actorId, authorization);
    this.logger.log(`Creating suggestion from ${resolvedActorId}`);
    return this.suggestionService.createSuggestion(dto, resolvedActorId);
  }

  @Get('suggestions')
  @ApiOperation({
    summary: 'Get suggestions',
    description: 'Retrieve suggestions with optional filters.',
  })
  @ApiQuery({ name: 'status', enum: GovernanceSuggestionStatus, required: false })
  @ApiQuery({ name: 'entityType', enum: GovernanceEntityType, required: false })
  @ApiQuery({ name: 'entityId', type: 'string', required: false })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiResponse({ status: 200, type: [GovernanceSuggestionResponseDto] })
  async getSuggestions(
    @Query('status') status?: GovernanceSuggestionStatus,
    @Query('entityType') entityType?: GovernanceEntityType,
    @Query('entityId') entityId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<GovernanceSuggestionResponseDto[]> {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    return this.suggestionService.getSuggestions({
      status: status as any,
      entityType: entityType as any,
      entityId,
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('suggestions/me/voting-feed')
  @ApiOperation({
    summary: 'Get voting feed for current actor',
    description:
      'Returns suggestions relevant to the actor (owner, publisher reviewer, or creator) with voting flags and percentages.',
  })
  @ApiQuery({ name: 'mode', required: false, enum: ['actionable', 'all'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Voting feed' })
  @ApiResponse({ status: 400, description: 'Missing X-Actor-Id header' })
  async getMyVotingFeed(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
    @Query('mode') mode?: 'actionable' | 'all',
    @Query('limit') limit?: string,
  ): Promise<any[]> {
    const resolvedActorId = this.assertAuthorizedActorContext(actorId, authorization);
    const actionableOnly = mode !== 'all';
    const parsedLimit = Number(limit);
    return this.suggestionService.getVotingFeedForActor(resolvedActorId, {
      actionableOnly,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('suggestions/me/audit-feed')
  @ApiOperation({
    summary: 'Get audit feed for current actor',
    description:
      'Returns paginated governance audit events related to the actor based on owned/relevant entities and created suggestions.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Audit feed for actor' })
  @ApiResponse({ status: 400, description: 'Missing X-Actor-Id header' })
  async getMyAuditFeed(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('approvedOnly') approvedOnly?: string,
  ): Promise<{ items: any[]; page: number; limit: number; hasMore: boolean }> {
    const resolvedActorId = this.assertAuthorizedActorContext(actorId, authorization);
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    const approvedOnlyFlag = approvedOnly == null
      ? true
      : !['0', 'false', 'off'].includes(String(approvedOnly).trim().toLowerCase());
    return this.suggestionService.getAuditFeedForActor(resolvedActorId, {
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
      approvedOnly: approvedOnlyFlag,
    });
  }

  @Get('suggestions/queue/system')
  @ApiOperation({ summary: 'System review queue (Collexionis collaborators)' })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiResponse({ status: 200, description: 'Suggestions in PENDING_SYSTEM' })
  async getSystemQueue(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<GovernanceSuggestionResponseDto[]> {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    return this.suggestionService.getSystemReviewQueue({
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('suggestions/queue/expert')
  @ApiOperation({ summary: 'Expert review queue' })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiResponse({ status: 200, description: 'Suggestions in PENDING_EXPERT' })
  async getExpertQueue(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<GovernanceSuggestionResponseDto[]> {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    return this.suggestionService.getExpertReviewQueue({
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('suggestions/:id')
  @ApiOperation({
    summary: 'Get suggestion details',
    description: 'Retrieve a single suggestion with its votes and metadata.',
  })
  @ApiParam({ name: 'id', type: 'string', description: 'Suggestion ID' })
  @ApiQuery({ name: 'votesLimit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Suggestion with votes' })
  @ApiResponse({ status: 404, description: 'Suggestion not found' })
  async getSuggestionDetail(
    @Param('id') suggestionId: string,
    @Query('votesLimit') votesLimit?: string,
  ): Promise<any> {
    this.logger.debug(`Fetching suggestion ${suggestionId}`);
    const parsedVotesLimit = Number(votesLimit);
    return this.suggestionService.getSuggestionDetail(suggestionId, {
      votesLimit: Number.isFinite(parsedVotesLimit) ? parsedVotesLimit : undefined,
    });
  }

  @Get('suggestions/:id/audit')
  @ApiOperation({
    summary: 'Get suggestion audit timeline',
    description: 'Returns paginated governance audit events for one suggestion with actor/source details.',
  })
  @ApiParam({ name: 'id', type: 'string', description: 'Suggestion ID' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Suggestion audit timeline' })
  async getSuggestionAudit(
    @Param('id') suggestionId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: any[]; page: number; limit: number; hasMore: boolean }> {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    return this.suggestionService.getSuggestionAuditTrail(suggestionId, {
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  // =========================================================================
  // VOTING ENDPOINTS
  // =========================================================================

  @Post('suggestions/:id/votes')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Vote on a suggestion',
    description: 'Cast a vote on an open suggestion. Handles publisher stage (final single vote) and community stage (threshold-based).',
  })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 201, description: 'Vote recorded' })
  @ApiResponse({ status: 400, description: 'Invalid vote, already voted, or missing header' })
  @ApiResponse({ status: 404, description: 'Suggestion not found' })
  async voteOnSuggestion(
    @Param('id') suggestionId: string,
    @Body() voteData: CreateGovernanceVoteDto,
    @Headers('x-actor-id') voterId: string,
    @Headers('authorization') authorization: string,
  ): Promise<any> {
    const resolvedVoterId = this.assertAuthorizedActorContext(voterId, authorization);
    this.logger.log(`Recording vote from ${resolvedVoterId} on suggestion ${suggestionId}`);
    return this.suggestionService.voteOnSuggestion(suggestionId, resolvedVoterId, voteData);
  }

  // =========================================================================
  // SYSTEM / EXPERT DECISION ENDPOINTS (Steps 6 & 7)
  // =========================================================================

  /**
   * Step 6: Collexionis collaborator decides on a PENDING_SYSTEM suggestion.
   * Body: { decision: 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT', reasoning?: string }
   */
  @Post('suggestions/:id/system-decide')
  @HttpCode(200)
  @ApiOperation({
    summary: 'System decision (Collexionis collaborator)',
    description: 'Decide on a suggestion that reached the PENDING_SYSTEM state after community vote expired.',
  })
  @ApiParam({ name: 'id', type: 'string' })
  async systemDecide(
    @Param('id') suggestionId: string,
    @Body() body: { decision: 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT'; reasoning?: string },
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<{ success: boolean }> {
    const resolvedActorId = this.assertAuthorizedActorContext(actorId, authorization);
    if (!body?.decision) throw new BadRequestException('decision is required');
    await this.suggestionService.systemDecide(
      suggestionId,
      resolvedActorId,
      body.decision,
      body.reasoning,
    );
    return { success: true };
  }

  /**
   * Step 7: Expert makes the final decision on a PENDING_EXPERT suggestion.
   * Body: { decision: 'APPROVE' | 'REJECT', reasoning?: string }
   */
  @Post('suggestions/:id/expert-decide')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Expert decision (final)',
    description: 'Expert makes the final, irrevocable decision on a PENDING_EXPERT suggestion.',
  })
  @ApiParam({ name: 'id', type: 'string' })
  async expertDecide(
    @Param('id') suggestionId: string,
    @Body() body: { decision: 'APPROVE' | 'REJECT'; reasoning?: string },
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
  ): Promise<{ success: boolean }> {
    const resolvedActorId = this.assertAuthorizedActorContext(actorId, authorization);
    if (!body?.decision || body.decision === 'ESCALATE_EXPERT' as any) {
      throw new BadRequestException('decision must be APPROVE or REJECT');
    }
    await this.suggestionService.expertDecide(
      suggestionId,
      resolvedActorId,
      body.decision,
      body.reasoning,
    );
    return { success: true };
  }

  /**
   * @deprecated Use POST suggestions/reconcile-lifecycle instead — handles all three lifecycle phases.
   * Kept for backward compatibility with older automatics versions.
   */
  @Post('suggestions/escalate-expired')
  @HttpCode(200)
  @ApiOperation({
    summary: '[DEPRECATED] Escalate expired community votes to PENDING_SYSTEM',
    description: 'Deprecated: use POST suggestions/reconcile-lifecycle. Kept for backward compatibility.',
    deprecated: true,
  })
  async escalateExpired(
    @Body() body: { expiryMinutes?: number; expiryDays?: number },
    @Headers('X-Service-Key') serviceKey: string,
  ): Promise<{ escalated: number }> {
    const expectedKey = String(process.env.INTERNAL_SERVICE_KEY || '').trim();
    const isProduction = process.env.NODE_ENV === 'production';
    if (!expectedKey && isProduction) {
      throw new BadRequestException('Internal lifecycle endpoints are disabled: INTERNAL_SERVICE_KEY not configured');
    }
    if (expectedKey && serviceKey !== expectedKey) {
      throw new BadRequestException('Invalid service key');
    }
    const escalated = await this.suggestionService.escalateExpiredToSystem(
      body?.expiryMinutes,
      body?.expiryDays,
    );
    return { escalated };
  }

  @Post('suggestions/reconcile-lifecycle')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reconcile full governance lifecycle (called by automatics)',
    description: 'Processes community expiry, system-review expiry, and expert-review expiry in one operation.',
  })
  async reconcileLifecycle(
    @Body()
    body: {
      communityExpiryMinutes?: number;
      systemReviewExpiryMinutes?: number;
      expertReviewExpiryMinutes?: number;
      expiryDays?: number;
    },
    @Headers('X-Service-Key') serviceKey: string,
  ): Promise<{
    communityToSystem: number;
    systemToExpert: number;
    expertClosedRejected: number;
  }> {
    const expectedKey = String(process.env.INTERNAL_SERVICE_KEY || '').trim();
    const isProduction = process.env.NODE_ENV === 'production';
    if (!expectedKey && isProduction) {
      throw new BadRequestException('Internal lifecycle endpoints are disabled: INTERNAL_SERVICE_KEY not configured');
    }
    if (expectedKey && serviceKey !== expectedKey) {
      throw new BadRequestException('Invalid service key');
    }

    return this.suggestionService.reconcileSuggestionLifecycle({
      communityExpiryMinutes: body?.communityExpiryMinutes,
      systemReviewExpiryMinutes: body?.systemReviewExpiryMinutes,
      expertReviewExpiryMinutes: body?.expertReviewExpiryMinutes,
      legacyCommunityExpiryDays: body?.expiryDays,
    });
  }
}

