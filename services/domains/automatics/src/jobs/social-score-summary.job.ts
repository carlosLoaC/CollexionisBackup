import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export interface SocialScoreSummaryResult {
  windowMs: number;
  totalSocialPosts: number;
  countByBucket: Record<string, number>;
  countByTemplateKey: Record<string, number>;
  avgScoreByBucket: Record<string, number>;
  avgScoreOverall: number;
  targetedPostsCount: number;
  globalPostsCount: number;
  generatedAt: string;
  durationMs: number;
}

const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_INTERVAL_MS = 23 * 60 * 60 * 1000;
const MAX_SCAN_ROWS = 2000;

@Injectable()
export class SocialScoreSummaryJob {
  private readonly logger = new Logger(SocialScoreSummaryJob.name);
  private lastRunAt: number | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs only if MIN_INTERVAL_MS has elapsed since last run.
   * Pass `force: true` to bypass throttle (e.g. manual API trigger).
   */
  async run(options?: { windowMs?: number; force?: boolean }): Promise<SocialScoreSummaryResult | null> {
    const now = Date.now();

    if (!options?.force && this.lastRunAt !== null && now - this.lastRunAt < MIN_INTERVAL_MS) {
      this.logger.debug('SocialScoreSummaryJob: throttled, skipping run');
      return null;
    }

    const start = Date.now();
    const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
    const since = new Date(now - windowMs);

    const rows = await this.prisma.systemPost.findMany({
      where: { createdAt: { gte: since } },
      select: { templateKey: true, templateData: true, targetActorId: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_SCAN_ROWS,
    });

    const socialRows = rows.filter((r) => {
      const data = r.templateData as Record<string, unknown>;
      return typeof data?.distributionBucket === 'string';
    });

    const countByBucket: Record<string, number> = {};
    const countByTemplateKey: Record<string, number> = {};
    const scoreAccByBucket: Record<string, number> = {};
    let scoreAccTotal = 0;
    let targetedCount = 0;
    let globalCount = 0;

    for (const row of socialRows) {
      const data = row.templateData as Record<string, unknown>;
      const bucket = String(data.distributionBucket);
      const score = typeof data.rankingSeedScore === 'number' ? data.rankingSeedScore : 0;
      const key = row.templateKey;

      countByBucket[bucket] = (countByBucket[bucket] ?? 0) + 1;
      countByTemplateKey[key] = (countByTemplateKey[key] ?? 0) + 1;
      scoreAccByBucket[bucket] = (scoreAccByBucket[bucket] ?? 0) + score;
      scoreAccTotal += score;

      if (row.targetActorId) {
        targetedCount += 1;
      } else {
        globalCount += 1;
      }
    }

    const avgScoreByBucket: Record<string, number> = {};
    for (const bucket of Object.keys(scoreAccByBucket)) {
      const count = countByBucket[bucket] ?? 1;
      avgScoreByBucket[bucket] = Math.round((scoreAccByBucket[bucket] / count) * 10_000) / 10_000;
    }

    const total = socialRows.length;
    const avgScoreOverall = total > 0
      ? Math.round((scoreAccTotal / total) * 10_000) / 10_000
      : 0;

    const result: SocialScoreSummaryResult = {
      windowMs,
      totalSocialPosts: total,
      countByBucket,
      countByTemplateKey,
      avgScoreByBucket,
      avgScoreOverall,
      targetedPostsCount: targetedCount,
      globalPostsCount: globalCount,
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    };

    this.lastRunAt = Date.now();
    this.logger.log(
      `SocialScoreSummaryJob: window=${windowMs}ms socialPosts=${total} avgScore=${avgScoreOverall} buckets=${JSON.stringify(countByBucket)}`,
    );

    return result;
  }
}
