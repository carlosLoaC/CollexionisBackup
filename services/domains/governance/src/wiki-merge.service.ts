import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SuggestionStatus } from '@collexionis/lib/prisma-client';
import { PrismaService } from './prisma.service';

export type MergeableEntityType =
  | 'PUBLISHER'
  | 'COLLECTION_TYPE'
  | 'COLLECTION_TAG'
  | 'COLLECTION'
  | 'ITEM'
  | 'ITEM_VERSION';

export type MergePreview = {
  entityType: MergeableEntityType;
  sourceId: string;
  canonicalId: string;
  sourceName: string;
  canonicalName: string;
  impact: Record<string, number>;
};

export type MergeResult = MergePreview & {
  appliedAt: string;
  adminActorId: string;
  reason: string | null;
};

/**
 * Manual wiki-entity merge: redirect every reference from `sourceId` to
 * `canonicalId`, then mark the source entity as MERGED. Used by system admins
 * (web) when a suggestion is confirmed to be a duplicate of an existing
 * entity, or when a report flags a copy-of-original.
 *
 * Idempotency: invoking merge on an already-MERGED source throws to avoid
 * silently double-running redirects.
 *
 * Strategy: every redirect runs inside a single Prisma transaction so the
 * operation is all-or-nothing per request.
 */
@Injectable()
export class WikiMergeService {
  private readonly logger = new Logger(WikiMergeService.name);

  constructor(private readonly prisma: PrismaService) {}

  async preview(
    entityType: MergeableEntityType,
    sourceId: string,
    canonicalId: string,
  ): Promise<MergePreview> {
    const ctx = await this.resolveContext(entityType, sourceId, canonicalId);
    const impact = await this.computeImpact(entityType, sourceId);
    return {
      entityType,
      sourceId,
      canonicalId,
      sourceName: ctx.sourceName,
      canonicalName: ctx.canonicalName,
      impact,
    };
  }

  async execute(
    entityType: MergeableEntityType,
    sourceId: string,
    canonicalId: string,
    adminActorId: string,
    reason: string | null,
  ): Promise<MergeResult> {
    const ctx = await this.resolveContext(entityType, sourceId, canonicalId);

    const impact = await this.prisma.$transaction(async (tx) => {
      const out: Record<string, number> = {};

      switch (entityType) {
        case 'PUBLISHER': {
          const r = await tx.collection.updateMany({
            where: { publisherId: sourceId },
            data: { publisherId: canonicalId },
          });
          out.collections_publisherId = r.count;
          break;
        }
        case 'COLLECTION_TYPE': {
          const c = await tx.collection.updateMany({
            where: { collectionTypeId: sourceId },
            data: { collectionTypeId: canonicalId },
          });
          out.collections_collectionTypeId = c.count;
          const t = await tx.collectionTag.updateMany({
            where: { collectionTypeId: sourceId },
            data: { collectionTypeId: canonicalId },
          });
          out.collectionTags_collectionTypeId = t.count;
          break;
        }
        case 'COLLECTION_TAG': {
          const c = await tx.collection.updateMany({
            where: { collectionTagId: sourceId },
            data: { collectionTagId: canonicalId },
          });
          out.collections_collectionTagId = c.count;
          const p = await tx.collectionTag.updateMany({
            where: { parentTagId: sourceId },
            data: { parentTagId: canonicalId },
          });
          out.collectionTags_parentTagId = p.count;
          break;
        }
        case 'COLLECTION': {
          const i = await tx.item.updateMany({
            where: { collectionId: sourceId },
            data: { collectionId: canonicalId },
          });
          out.items_collectionId = i.count;
          const u = await tx.userCollection.updateMany({
            where: { CollectionId: sourceId },
            data: { CollectionId: canonicalId },
          });
          out.userCollections_CollectionId = u.count;
          const tt = await tx.tradingTransaction.updateMany({
            where: { CollectionId: sourceId },
            data: { CollectionId: canonicalId },
          });
          out.tradingTransactions_CollectionId = tt.count;
          out.wishlist_TargetId = await this.redirectWishlist(
            tx,
            'COLLECTION',
            sourceId,
            canonicalId,
          );
          break;
        }
        case 'ITEM': {
          const v = await tx.itemVersion.updateMany({
            where: { itemId: sourceId },
            data: { itemId: canonicalId },
          });
          out.itemVersions_itemId = v.count;
          const u = await tx.userItem.updateMany({
            where: { ItemId: sourceId },
            data: { ItemId: canonicalId },
          });
          out.userItems_ItemId = u.count;
          const tt = await tx.tradingTransaction.updateMany({
            where: { ItemId: sourceId },
            data: { ItemId: canonicalId },
          });
          out.tradingTransactions_ItemId = tt.count;
          out.wishlist_TargetId = await this.redirectWishlist(
            tx,
            'ITEM',
            sourceId,
            canonicalId,
          );
          break;
        }
        case 'ITEM_VERSION': {
          const u = await tx.userItem.updateMany({
            where: { ItemVersionId: sourceId },
            data: { ItemVersionId: canonicalId },
          });
          out.userItems_ItemVersionId = u.count;
          const uv = await tx.userItemVersion.updateMany({
            where: { ItemVersionId: sourceId },
            data: { ItemVersionId: canonicalId },
          });
          out.userItemVersions_ItemVersionId = uv.count;
          const tt = await tx.tradingTransaction.updateMany({
            where: { ItemVersionId: sourceId },
            data: { ItemVersionId: canonicalId },
          });
          out.tradingTransactions_ItemVersionId = tt.count;
          out.wishlist_TargetId = await this.redirectWishlist(
            tx,
            'ITEM_VERSION',
            sourceId,
            canonicalId,
          );
          break;
        }
        default:
          throw new BadRequestException(`Unsupported entityType: ${entityType}`);
      }

      // Mark source as MERGED. Each wiki entity has its own table.
      const now = new Date();
      const mergedPatch = { suggestionStatus: SuggestionStatus.MERGED, updatedAt: now };
      switch (entityType) {
        case 'PUBLISHER':
          await tx.publisher.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
        case 'COLLECTION_TYPE':
          await tx.collectionType.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
        case 'COLLECTION_TAG':
          await tx.collectionTag.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
        case 'COLLECTION':
          await tx.collection.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
        case 'ITEM':
          await tx.item.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
        case 'ITEM_VERSION':
          await tx.itemVersion.update({ where: { id: sourceId }, data: mergedPatch as any });
          break;
      }

      await tx.adminActionAudit.create({
        data: {
          AdminActorId: adminActorId,
          Action: 'WIKI_MERGE',
          TargetEntityType: entityType,
          TargetEntityId: sourceId,
          Severity: 'CRITICAL' as any,
          Reason: reason,
          PreviousState: { sourceId, sourceName: ctx.sourceName } as any,
          NewState: { canonicalId, canonicalName: ctx.canonicalName } as any,
          Metadata: { impact: out } as any,
        },
      });

      return out;
    });

    this.logger.log(
      `wiki merge ${entityType} ${sourceId} -> ${canonicalId} by ${adminActorId} | ${JSON.stringify(
        impact,
      )}`,
    );

    return {
      entityType,
      sourceId,
      canonicalId,
      sourceName: ctx.sourceName,
      canonicalName: ctx.canonicalName,
      impact,
      appliedAt: new Date().toISOString(),
      adminActorId,
      reason,
    };
  }

  private async resolveContext(
    entityType: MergeableEntityType,
    sourceId: string,
    canonicalId: string,
  ): Promise<{ sourceName: string; canonicalName: string }> {
    if (!sourceId || !canonicalId) {
      throw new BadRequestException('sourceId and canonicalId are required');
    }
    if (sourceId === canonicalId) {
      throw new BadRequestException('sourceId and canonicalId must differ');
    }

    const getRow = async (
      id: string,
    ): Promise<{ id: string; name: string; suggestionStatus: SuggestionStatus } | null> => {
      switch (entityType) {
        case 'PUBLISHER': {
          const r = await this.prisma.publisher.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.name, suggestionStatus: r.suggestionStatus } : null;
        }
        case 'COLLECTION_TYPE': {
          const r = await this.prisma.collectionType.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.name, suggestionStatus: r.suggestionStatus } : null;
        }
        case 'COLLECTION_TAG': {
          const r = await this.prisma.collectionTag.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.name, suggestionStatus: r.suggestionStatus } : null;
        }
        case 'COLLECTION': {
          const r = await this.prisma.collection.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.name, suggestionStatus: r.suggestionStatus } : null;
        }
        case 'ITEM': {
          const r = await this.prisma.item.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.name, suggestionStatus: r.suggestionStatus } : null;
        }
        case 'ITEM_VERSION': {
          const r = await this.prisma.itemVersion.findUnique({ where: { id } });
          return r ? { id: r.id, name: r.versionName, suggestionStatus: r.suggestionStatus } : null;
        }
      }
    };

    const [source, canonical] = await Promise.all([getRow(sourceId), getRow(canonicalId)]);
    if (!source) throw new NotFoundException(`Source ${entityType} ${sourceId} not found`);
    if (!canonical) {
      throw new NotFoundException(`Canonical ${entityType} ${canonicalId} not found`);
    }
    if (source.suggestionStatus === SuggestionStatus.MERGED) {
      throw new BadRequestException(`Source ${entityType} ${sourceId} is already MERGED`);
    }
    return { sourceName: source.name, canonicalName: canonical.name };
  }

  private async computeImpact(
    entityType: MergeableEntityType,
    sourceId: string,
  ): Promise<Record<string, number>> {
    switch (entityType) {
      case 'PUBLISHER':
        return {
          collections_publisherId: await this.prisma.collection.count({
            where: { publisherId: sourceId },
          }),
        };
      case 'COLLECTION_TYPE':
        return {
          collections_collectionTypeId: await this.prisma.collection.count({
            where: { collectionTypeId: sourceId },
          }),
          collectionTags_collectionTypeId: await this.prisma.collectionTag.count({
            where: { collectionTypeId: sourceId },
          }),
        };
      case 'COLLECTION_TAG':
        return {
          collections_collectionTagId: await this.prisma.collection.count({
            where: { collectionTagId: sourceId },
          }),
          collectionTags_parentTagId: await this.prisma.collectionTag.count({
            where: { parentTagId: sourceId },
          }),
        };
      case 'COLLECTION':
        return {
          items_collectionId: await this.prisma.item.count({
            where: { collectionId: sourceId },
          }),
          userCollections_CollectionId: await this.prisma.userCollection.count({
            where: { CollectionId: sourceId },
          }),
          tradingTransactions_CollectionId: await this.prisma.tradingTransaction.count({
            where: { CollectionId: sourceId },
          }),
          wishlist_TargetId: await this.prisma.wishlist.count({
            where: { TargetType: 'COLLECTION' as any, TargetId: sourceId },
          }),
        };
      case 'ITEM':
        return {
          itemVersions_itemId: await this.prisma.itemVersion.count({
            where: { itemId: sourceId },
          }),
          userItems_ItemId: await this.prisma.userItem.count({
            where: { ItemId: sourceId },
          }),
          tradingTransactions_ItemId: await this.prisma.tradingTransaction.count({
            where: { ItemId: sourceId },
          }),
          wishlist_TargetId: await this.prisma.wishlist.count({
            where: { TargetType: 'ITEM' as any, TargetId: sourceId },
          }),
        };
      case 'ITEM_VERSION':
        return {
          userItems_ItemVersionId: await this.prisma.userItem.count({
            where: { ItemVersionId: sourceId },
          }),
          userItemVersions_ItemVersionId: await this.prisma.userItemVersion.count({
            where: { ItemVersionId: sourceId },
          }),
          tradingTransactions_ItemVersionId: await this.prisma.tradingTransaction.count({
            where: { ItemVersionId: sourceId },
          }),
          wishlist_TargetId: await this.prisma.wishlist.count({
            where: { TargetType: 'ITEM_VERSION' as any, TargetId: sourceId },
          }),
        };
    }
  }

  /**
   * Wishlist has a unique constraint (ActorId, TargetType, TargetId). If a user
   * already wishes the canonical, drop the source row instead of redirecting
   * (which would violate the unique constraint). Returns total rows touched
   * (deleted + updated).
   */
  private async redirectWishlist(
    tx: Prisma.TransactionClient,
    targetType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION',
    sourceId: string,
    canonicalId: string,
  ): Promise<number> {
    // Delete source rows whose owner already has the canonical wishlist row.
    const conflicting = await tx.wishlist.findMany({
      where: { TargetType: targetType as any, TargetId: sourceId },
      select: { Id: true, ActorId: true },
    });
    let deleted = 0;
    const remap: string[] = [];
    for (const row of conflicting) {
      const dup = await tx.wishlist.findFirst({
        where: {
          ActorId: row.ActorId,
          TargetType: targetType as any,
          TargetId: canonicalId,
        },
        select: { Id: true },
      });
      if (dup) {
        await tx.wishlist.delete({ where: { Id: row.Id } });
        deleted += 1;
      } else {
        remap.push(row.Id);
      }
    }
    if (remap.length > 0) {
      await tx.wishlist.updateMany({
        where: { Id: { in: remap } },
        data: { TargetId: canonicalId },
      });
    }
    return deleted + remap.length;
  }
}
