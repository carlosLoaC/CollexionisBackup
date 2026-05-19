import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

type EntityKey = 'PUBLISHER' | 'COLLECTION_TYPE' | 'COLLECTION_TAG' | 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';

const STATUS_VALUES = [
  'PENDING',
  'SIMILARITY_CHECK',
  'PUBLISHER_REVIEW',
  'COMMUNITY_VOTING',
  'SYSTEM_REVIEW',
  'APPROVED',
  'REJECTED',
  'MERGED',
] as const;
type Status = (typeof STATUS_VALUES)[number];

export type EntityStats = {
  entityType: EntityKey;
  total: number;
  byStatus: Record<Status, number>;
  createdLast7d: number;
  createdLast30d: number;
};

export type SimilarityStatsResponse = {
  generatedAt: string;
  entities: EntityStats[];
  totals: {
    total: number;
    byStatus: Record<Status, number>;
    pendingDecisionTotal: number;
    approvedTotal: number;
    rejectedTotal: number;
    mergedTotal: number;
  };
};

@Injectable()
export class SimilarityStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(): Promise<SimilarityStatsResponse> {
    const now = new Date();
    const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const modelFor = (e: EntityKey) => {
      switch (e) {
        case 'PUBLISHER':
          return this.prisma.publisher;
        case 'COLLECTION_TYPE':
          return this.prisma.collectionType;
        case 'COLLECTION_TAG':
          return this.prisma.collectionTag;
        case 'COLLECTION':
          return this.prisma.collection;
        case 'ITEM':
          return this.prisma.item;
        case 'ITEM_VERSION':
          return this.prisma.itemVersion;
      }
    };

    const entities: EntityKey[] = [
      'PUBLISHER',
      'COLLECTION_TYPE',
      'COLLECTION_TAG',
      'COLLECTION',
      'ITEM',
      'ITEM_VERSION',
    ];

    const results = await Promise.all(
      entities.map(async (entityType) => {
        const model = modelFor(entityType) as unknown as {
          groupBy: (args: unknown) => Promise<Array<{ suggestionStatus: Status; _count: { _all: number } }>>;
          count: (args?: unknown) => Promise<number>;
        };

        const [groups, total, createdLast7d, createdLast30d] = await Promise.all([
          model.groupBy({
            by: ['suggestionStatus'],
            _count: { _all: true },
          }),
          model.count(),
          model.count({ where: { createdAt: { gte: d7 } } }),
          model.count({ where: { createdAt: { gte: d30 } } }),
        ]);

        const byStatus = STATUS_VALUES.reduce<Record<Status, number>>((acc, s) => {
          acc[s] = 0;
          return acc;
        }, {} as Record<Status, number>);
        for (const g of groups) {
          if (g.suggestionStatus in byStatus) {
            byStatus[g.suggestionStatus] = g._count._all;
          }
        }

        return {
          entityType,
          total,
          byStatus,
          createdLast7d,
          createdLast30d,
        } satisfies EntityStats;
      }),
    );

    const totalsByStatus = STATUS_VALUES.reduce<Record<Status, number>>((acc, s) => {
      acc[s] = 0;
      return acc;
    }, {} as Record<Status, number>);
    let grandTotal = 0;
    for (const e of results) {
      grandTotal += e.total;
      for (const s of STATUS_VALUES) totalsByStatus[s] += e.byStatus[s];
    }

    const pendingDecisionTotal =
      totalsByStatus.PENDING +
      totalsByStatus.SIMILARITY_CHECK +
      totalsByStatus.PUBLISHER_REVIEW +
      totalsByStatus.COMMUNITY_VOTING +
      totalsByStatus.SYSTEM_REVIEW;

    return {
      generatedAt: now.toISOString(),
      entities: results,
      totals: {
        total: grandTotal,
        byStatus: totalsByStatus,
        pendingDecisionTotal,
        approvedTotal: totalsByStatus.APPROVED,
        rejectedTotal: totalsByStatus.REJECTED,
        mergedTotal: totalsByStatus.MERGED,
      },
    };
  }
}
