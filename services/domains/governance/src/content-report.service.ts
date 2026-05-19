import {
  ContentReportEntityType,
  ContentReportReason,
  ContentReportStatus,
} from '@collexionis/lib/enums';
import {
  ContentReportResponseDto,
  CreateContentReportDto,
} from '@collexionis/lib/dtos';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * Threshold rules (v1):
 *  - The first report on a given (EntityType, EntityId, Reason) tuple stays PENDING.
 *  - Subsequent reports on the same tuple do NOT create new rows; they bump the
 *    AggregateCount on the canonical PENDING row (anti-spam + signal aggregation).
 *  - Once AggregateCount reaches `community_threshold`, the row is escalated to
 *    `ESCALATED_COMMUNITY`.
 *  - At `expert_threshold`, it is escalated to `ESCALATED_EXPERT`.
 *  - A reporter may CANCEL their own report only while it's still PENDING and
 *    AggregateCount === 1 (otherwise other people are co-signing the report and
 *    a unilateral cancel would erase their voice).
 *
 * Thresholds are stored in SystemSetting and refreshed every 30s.
 */
const DEFAULT_COMMUNITY_THRESHOLD = 3;
const DEFAULT_EXPERT_THRESHOLD = 10;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const DEFAULT_RATE_LIMIT_MAX = 5;
const REPORT_CONFIG_TTL_MS = 30_000;

type ReportConfig = {
  communityThreshold: number;
  expertThreshold: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
};

@Injectable()
export class ContentReportService {
  private readonly logger = new Logger(ContentReportService.name);
  private configCache: ReportConfig | null = null;
  private configCacheAt = 0;

  constructor(private readonly prisma: PrismaService) {}

  private async getConfig(): Promise<ReportConfig> {
    const now = Date.now();
    if (this.configCache && now - this.configCacheAt < REPORT_CONFIG_TTL_MS) {
      return this.configCache;
    }
    const readNumber = async (key: string, fallback: number): Promise<number> => {
      try {
        const row = await this.prisma.systemSetting.findUnique({
          where: { key },
          select: { value: true },
        });
        const parsed = Number(row?.value ?? fallback);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
      } catch {
        return fallback;
      }
    };
    const [community, expert, windowSec, max] = await Promise.all([
      readNumber('governance.reports.community_threshold', DEFAULT_COMMUNITY_THRESHOLD),
      readNumber('governance.reports.expert_threshold', DEFAULT_EXPERT_THRESHOLD),
      readNumber('governance.reports.rate_limit_window_seconds', DEFAULT_RATE_LIMIT_WINDOW_MS / 1000),
      readNumber('governance.reports.rate_limit_max_per_window', DEFAULT_RATE_LIMIT_MAX),
    ]);
    this.configCache = {
      communityThreshold: Math.floor(community),
      expertThreshold: Math.floor(expert),
      rateLimitWindowMs: Math.floor(windowSec * 1000),
      rateLimitMax: Math.floor(max),
    };
    this.configCacheAt = now;
    return this.configCache;
  }

  async create(
    dto: CreateContentReportDto,
    reporterActorId: string,
  ): Promise<ContentReportResponseDto> {
    if (!reporterActorId) {
      throw new ForbiddenException('Reporter actor id is required');
    }
    const config = await this.getConfig();
    if (dto.Reason === ContentReportReason.COPY_OF_ORIGINAL) {
      if (!dto.OriginalEntityId || !dto.OriginalEntityType) {
        throw new BadRequestException(
          'originalEntityId and originalEntityType are required when reason=COPY_OF_ORIGINAL',
        );
      }
      if (dto.OriginalEntityId === dto.EntityId) {
        throw new BadRequestException('originalEntityId must differ from entityId');
      }
    }

    // Anti-spam: cap reports per actor per window.
    const recentByActor = await this.prisma.contentReport.count({
      where: {
        ReporterActorId: reporterActorId,
        CreatedAt: { gte: new Date(Date.now() - config.rateLimitWindowMs) },
      },
    });
    if (recentByActor >= config.rateLimitMax) {
      const windowSec = Math.round(config.rateLimitWindowMs / 1000);
      throw new ForbiddenException(
        `Rate limit exceeded: max ${config.rateLimitMax} reports per ${windowSec}s`,
      );
    }

    // Aggregate-or-create: same (entity, reason) is a co-signature.
    const existing = await this.prisma.contentReport.findFirst({
      where: {
        EntityType: dto.EntityType as any,
        EntityId: dto.EntityId,
        Reason: dto.Reason as any,
        Status: { in: [ContentReportStatus.PENDING, ContentReportStatus.ESCALATED_COMMUNITY] as any },
      },
      orderBy: { CreatedAt: 'asc' },
    });

    if (existing) {
      // Refuse double-cosign by the same actor.
      if (String((existing as any).ReporterActorId) === String(reporterActorId)) {
        return this.toResponse(existing);
      }

      const nextCount = ((existing as any).AggregateCount || 1) + 1;
      const nextStatus = this.deriveStatusFromCount(nextCount, (existing as any).Status, config);
      const updated = await this.prisma.contentReport.update({
        where: { Id: (existing as any).Id },
        data: {
          AggregateCount: nextCount,
          Status: nextStatus as any,
        },
      });
      return this.toResponse(updated);
    }

    const created = await this.prisma.contentReport.create({
      data: {
        EntityType: dto.EntityType as any,
        EntityId: dto.EntityId,
        ReporterActorId: reporterActorId,
        Reason: dto.Reason as any,
        OriginalEntityType: (dto.OriginalEntityType ?? null) as any,
        OriginalEntityId: dto.OriginalEntityId ?? null,
        Description: dto.Description?.trim() || null,
        Status: ContentReportStatus.PENDING as any,
        AggregateCount: 1,
      },
    });

    return this.toResponse(created);
  }

  async findById(id: string): Promise<ContentReportResponseDto> {
    const row = await this.prisma.contentReport.findUnique({ where: { Id: id } });
    if (!row) throw new NotFoundException(`ContentReport ${id} not found`);
    return this.toResponse(row);
  }

  async list(filters: {
    entityType?: ContentReportEntityType;
    entityId?: string;
    status?: ContentReportStatus;
    reporterActorId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: ContentReportResponseDto[]; total: number }> {
    const where: any = {};
    if (filters.entityType) where.EntityType = filters.entityType;
    if (filters.entityId) where.EntityId = filters.entityId;
    if (filters.status) where.Status = filters.status;
    if (filters.reporterActorId) where.ReporterActorId = filters.reporterActorId;

    const take = Math.min(Math.max(filters.limit ?? 20, 1), 100);
    const skip = Math.max(filters.offset ?? 0, 0);

    const [rows, total] = await Promise.all([
      this.prisma.contentReport.findMany({
        where,
        orderBy: { CreatedAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.contentReport.count({ where }),
    ]);

    return { items: rows.map((r: any) => this.toResponse(r)), total };
  }

  async cancel(id: string, requesterActorId: string): Promise<ContentReportResponseDto> {
    const row = await this.prisma.contentReport.findUnique({ where: { Id: id } });
    if (!row) throw new NotFoundException(`ContentReport ${id} not found`);
    if (String((row as any).ReporterActorId) !== String(requesterActorId)) {
      throw new ForbiddenException('Only the reporter can cancel this report');
    }
    if ((row as any).Status !== ContentReportStatus.PENDING) {
      throw new ForbiddenException('Report cannot be cancelled in its current state');
    }
    if (((row as any).AggregateCount || 1) > 1) {
      throw new ForbiddenException(
        'Report has co-signers; it cannot be cancelled unilaterally',
      );
    }
    const updated = await this.prisma.contentReport.update({
      where: { Id: id },
      data: {
        Status: ContentReportStatus.CANCELLED as any,
        ResolvedAt: new Date(),
        ResolvedByActorId: requesterActorId,
      },
    });
    return this.toResponse(updated);
  }

  async resolve(
    id: string,
    decision: ContentReportStatus.RESOLVED_VALID | ContentReportStatus.RESOLVED_INVALID,
    resolverActorId: string,
    notes?: string,
  ): Promise<ContentReportResponseDto> {
    const row = await this.prisma.contentReport.findUnique({ where: { Id: id } });
    if (!row) throw new NotFoundException(`ContentReport ${id} not found`);
    const current = (row as any).Status as ContentReportStatus;
    if (
      current !== ContentReportStatus.PENDING &&
      current !== ContentReportStatus.ESCALATED_COMMUNITY &&
      current !== ContentReportStatus.ESCALATED_EXPERT
    ) {
      throw new ForbiddenException(`Report cannot be resolved from status ${current}`);
    }
    const updated = await this.prisma.contentReport.update({
      where: { Id: id },
      data: {
        Status: decision as any,
        ResolvedAt: new Date(),
        ResolvedByActorId: resolverActorId,
        ResolutionNotes: notes?.trim() || null,
      },
    });
    return this.toResponse(updated);
  }

  private deriveStatusFromCount(
    count: number,
    currentStatus: string,
    config: ReportConfig,
  ): ContentReportStatus {
    if (count >= config.expertThreshold) return ContentReportStatus.ESCALATED_EXPERT;
    if (count >= config.communityThreshold) return ContentReportStatus.ESCALATED_COMMUNITY;
    return (currentStatus as ContentReportStatus) || ContentReportStatus.PENDING;
  }

  private toResponse(row: any): ContentReportResponseDto {
    return {
      Id: String(row.Id),
      EntityType: row.EntityType as ContentReportEntityType,
      EntityId: String(row.EntityId),
      ReporterActorId: String(row.ReporterActorId),
      Reason: row.Reason as ContentReportReason,
      OriginalEntityType: (row.OriginalEntityType ?? null) as ContentReportEntityType | null,
      OriginalEntityId: row.OriginalEntityId ?? null,
      Description: row.Description ?? null,
      Status: row.Status as ContentReportStatus,
      AggregateCount: Number(row.AggregateCount ?? 1),
      ResolvedAt: row.ResolvedAt ? new Date(row.ResolvedAt).toISOString() : null,
      ResolvedByActorId: row.ResolvedByActorId ?? null,
      ResolutionNotes: row.ResolutionNotes ?? null,
      CreatedAt: new Date(row.CreatedAt).toISOString(),
      UpdatedAt: new Date(row.UpdatedAt).toISOString(),
    };
  }
}
