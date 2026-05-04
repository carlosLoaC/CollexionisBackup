import { createHash, timingSafeEqual } from 'crypto';
import { Controller, ForbiddenException, Get, Logger, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { FeedService } from './feed.service';

@ApiTags('Feed')
@Controller(['social/feed', 'feed'])
export class FeedController {
  private readonly logger = new Logger(FeedController.name);

  constructor(private readonly feedService: FeedService) {}

  /**
  * GET /social/feed/composed
  * (legacy-compatible alias: /feed/composed)
   * Composed home feed for mobile and web placements.
   * Merges user posts, system events, and sponsored cards with
   * placement-aware ad density and A/B variant assignment.
   */
  @Get('composed')
  @ApiOperation({ summary: 'Get composed home feed' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'placement', required: false, type: String })
  @ApiQuery({ name: 'actorId', required: false, type: String })
  @ApiQuery({ name: 'debugScores', required: false, type: Boolean })
  @ApiQuery({ name: 'countryCode', required: false, type: String })
  @ApiQuery({ name: 'language', required: false, type: String })
  @ApiQuery({ name: 'sessionDepth', required: false, type: Number })
  @ApiQuery({ name: 'interactionScore', required: false, type: Number })
  @ApiQuery({ name: 'fatigueScore', required: false, type: Number })
  @ApiQuery({ name: 'noveltyPreference', required: false, type: Number })
  async getComposedFeed(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @Query('placement') placement?: string,
    @Query('actorId') actorId?: string,
    @Query('debugScores') debugScores?: string,
    @Query('countryCode') countryCode?: string,
    @Query('language') language?: string,
    @Query('sessionDepth') sessionDepth?: string,
    @Query('interactionScore') interactionScore?: string,
    @Query('fatigueScore') fatigueScore?: string,
    @Query('noveltyPreference') noveltyPreference?: string,
  ) {
    const debugScoresEnabled = debugScores === 'true' || debugScores === '1';
    if (debugScoresEnabled && !this.canAccessDebugScores(req)) {
      throw new ForbiddenException('debugScores is only available for internal access');
    }

    return this.feedService.getComposedFeed({
      page: Number(page ?? 1),
      limit: Math.min(Number(limit ?? 20), 50),
      cursor,
      placement: placement ?? 'MOBILE_HOME',
      actorId,
      debugScores: debugScoresEnabled,
      countryCode,
      language,
      sessionDepth: sessionDepth !== undefined ? Number(sessionDepth) : undefined,
      interactionScore: interactionScore !== undefined ? Number(interactionScore) : undefined,
      fatigueScore: fatigueScore !== undefined ? Number(fatigueScore) : undefined,
      noveltyPreference: noveltyPreference !== undefined ? Number(noveltyPreference) : undefined,
    });
  }

  private canAccessDebugScores(req: Request): boolean {
    if (process.env.NODE_ENV !== 'production') return true;

    const expectedKey = (process.env.SYSTEM_API_KEY || '').trim();
    if (!expectedKey) return false;
    const providedKey = String(req.headers['x-system-key'] || '').trim();
    return this.secureEquals(providedKey, expectedKey);
  }

  private secureEquals(provided: string, expected: string): boolean {
    if (!provided || !expected) return false;
    const providedHash = createHash('sha256').update(provided, 'utf8').digest();
    const expectedHash = createHash('sha256').update(expected, 'utf8').digest();
    return timingSafeEqual(providedHash, expectedHash);
  }
}
