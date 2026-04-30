import { Injectable, Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

type AlignmentSummary = {
  items: number;
  itemVersions: number;
  collections: number;
  errors: number;
};

/**
 * InventoryAlignmentJob — alignment step after a creation suggestion is REJECTED.
 *
 * When a wiki entity (Item / ItemVersion / Collection) suggestion is rejected
 * (meaning the community determined it is actually the same as an existing
 * entity), users who have inventory records pointing to the rejected entity
 * need to be migrated to the correct / canonical entity.
 *
 * Flow:
 *   1. Find all wiki entities with suggestionStatus = REJECTED that have not
 *      yet been aligned (checked via a migration marker field or absence of
 *      similarityMatches redirect).
 *   2. For each rejected entity, pick the best match from similarityMatches
 *      (highest score → the "canonical" entity).
 *   3. Reassign all inventory records (UserItem / UserItemVersion /
 *      UserCollection) from the rejected entity to the canonical entity.
 *   4. Mark the rejected entity as MERGED so it is not processed again.
 */
@Injectable()
export class InventoryAlignmentJob {
  private readonly logger = new Logger(InventoryAlignmentJob.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<AlignmentSummary> {
    this.logger.log('InventoryAlignmentJob: starting...');

    const summary: AlignmentSummary = { items: 0, itemVersions: 0, collections: 0, errors: 0 };

    await Promise.all([
      this.alignItems(summary),
      this.alignItemVersions(summary),
      this.alignCollections(summary),
    ]);

    this.logger.log(
      `InventoryAlignmentJob: done — items=${summary.items}, versions=${summary.itemVersions}, collections=${summary.collections}, errors=${summary.errors}`,
    );

    return summary;
  }

  // ---------------------------------------------------------------------------
  // Items
  // ---------------------------------------------------------------------------

  private async alignItems(summary: AlignmentSummary): Promise<void> {
    const rejectedItems = await this.prisma.item.findMany({
      where: { suggestionStatus: SuggestionStatus.REJECTED },
      select: { id: true, similarityMatches: true },
    });

    for (const item of rejectedItems) {
      try {
        const shouldAlign = await this.isRejectedCreationSuggestion('ITEM', item.id);
        if (!shouldAlign) continue;

        const canonicalId = this.pickBestMatch(item.similarityMatches, 'itemId');
        if (!canonicalId) {
          this.logger.warn(`Item ${item.id} is REJECTED but has no similarity match — skipping`);
          continue;
        }

        const affected = await this.prisma.userItem.updateMany({
          where: { ItemId: item.id },
          data: { ItemId: canonicalId },
        });

        if (affected.count > 0) {
          this.logger.log(
            `Aligned ${affected.count} UserItem record(s): ${item.id} → ${canonicalId}`,
          );
          summary.items += affected.count;
        }

        // Mark as MERGED so this job doesn't process it again
        await this.prisma.item.update({
          where: { id: item.id },
          data: { suggestionStatus: SuggestionStatus.MERGED },
        });
      } catch (err) {
        this.logger.error(`Error aligning item ${item.id}: ${err}`);
        summary.errors++;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // ItemVersions
  // ---------------------------------------------------------------------------

  private async alignItemVersions(summary: AlignmentSummary): Promise<void> {
    const rejectedVersions = await this.prisma.itemVersion.findMany({
      where: { suggestionStatus: SuggestionStatus.REJECTED },
      select: { id: true, similarityMatches: true },
    });

    for (const version of rejectedVersions) {
      try {
        const shouldAlign = await this.isRejectedCreationSuggestion('ITEM_VERSION', version.id);
        if (!shouldAlign) continue;

        const canonicalId = this.pickBestMatch(
          version.similarityMatches,
          'versionId',
          'itemVersionId',
        );
        if (!canonicalId) {
          this.logger.warn(
            `ItemVersion ${version.id} is REJECTED but has no similarity match — skipping`,
          );
          continue;
        }

        const affected = await this.prisma.userItemVersion.updateMany({
          where: { ItemVersionId: version.id },
          data: { ItemVersionId: canonicalId },
        });

        if (affected.count > 0) {
          this.logger.log(
            `Aligned ${affected.count} UserItemVersion record(s): ${version.id} → ${canonicalId}`,
          );
          summary.itemVersions += affected.count;
        }

        await this.prisma.itemVersion.update({
          where: { id: version.id },
          data: { suggestionStatus: SuggestionStatus.MERGED },
        });
      } catch (err) {
        this.logger.error(`Error aligning itemVersion ${version.id}: ${err}`);
        summary.errors++;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collections
  // ---------------------------------------------------------------------------

  private async alignCollections(summary: AlignmentSummary): Promise<void> {
    const rejectedCollections = await this.prisma.collection.findMany({
      where: { suggestionStatus: SuggestionStatus.REJECTED },
      select: { id: true, similarityMatches: true },
    });

    for (const col of rejectedCollections) {
      try {
        const shouldAlign = await this.isRejectedCreationSuggestion('COLLECTION', col.id);
        if (!shouldAlign) continue;

        const canonicalId = this.pickBestMatch(col.similarityMatches, 'collectionId');
        if (!canonicalId) {
          this.logger.warn(
            `Collection ${col.id} is REJECTED but has no similarity match — skipping`,
          );
          continue;
        }

        const affected = await this.prisma.userCollection.updateMany({
          where: { CollectionId: col.id },
          data: { CollectionId: canonicalId },
        });

        if (affected.count > 0) {
          this.logger.log(
            `Aligned ${affected.count} UserCollection record(s): ${col.id} → ${canonicalId}`,
          );
          summary.collections += affected.count;
        }

        await this.prisma.collection.update({
          where: { id: col.id },
          data: { suggestionStatus: SuggestionStatus.MERGED },
        });
      } catch (err) {
        this.logger.error(`Error aligning collection ${col.id}: ${err}`);
        summary.errors++;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Pick the canonical entity ID from the similarityMatches JSON array.
   * Expects entries like: { itemId, score } or { id, score }.
   * Returns the ID of the entry with the highest score.
   */
  private pickBestMatch(
    similarityMatches: unknown,
    ...idFields: string[]
  ): string | null {
    if (!Array.isArray(similarityMatches) || similarityMatches.length === 0) return null;

    type MatchEntry = Record<string, unknown>;
    const sorted = [...(similarityMatches as MatchEntry[])].sort(
      (a, b) => (Number(b['score']) || 0) - (Number(a['score']) || 0),
    );

    for (const match of sorted) {
      for (const field of idFields) {
        const id = (match[field] || match['id']) as string | undefined;
        if (id && typeof id === 'string') return id;
      }
    }

    return null;
  }

  /**
   * Align only when the rejected governance decision belongs to a creation flow.
   * Creation is inferred by oldValue being null/none-like.
   */
  private async isRejectedCreationSuggestion(entityType: string, entityId: string): Promise<boolean> {
    const rejected = await this.prisma.suggestion.findFirst({
      where: {
        entityType: entityType as any,
        entityId,
        status: 'REJECTED' as any,
      },
      orderBy: { closedAt: 'desc' },
      select: { oldValue: true },
    });

    if (!rejected) return false;

    const normalized = String(rejected.oldValue ?? '').trim().toLowerCase();
    return (
      !normalized ||
      normalized === 'none' ||
      normalized === 'null' ||
      normalized === 'undefined' ||
      normalized === 'sin valor' ||
      normalized === 'n/a' ||
      normalized === '-'
    );
  }
}
