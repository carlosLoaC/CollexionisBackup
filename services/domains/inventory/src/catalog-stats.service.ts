import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * Rarity probability thresholds (collectibles industry standard).
 *
 * The rarityScore is the probability [0, 1] that a given entity
 * appears in a randomly-chosen inventory entry on the platform.
 * Lower probability → higher rarity.
 */
const RARITY_THRESHOLDS: Array<{ threshold: number; value: string }> = [
  { threshold: 0.001, value: 'MYTHIC' },
  { threshold: 0.01,  value: 'LEGENDARY' },
  { threshold: 0.05,  value: 'EPIC' },
  { threshold: 0.15,  value: 'RARE' },
  { threshold: 0.35,  value: 'UNCOMMON' },
  { threshold: Infinity, value: 'COMMON' },
];

function probabilityToRarity(score: number): string {
  for (const tier of RARITY_THRESHOLDS) {
    if (score < tier.threshold) return tier.value;
  }
  return 'COMMON';
}

@Injectable()
export class CatalogStatsService {
  private readonly logger = new Logger(CatalogStatsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // -----------------------------------------------------------------------
  // Public orchestrators — called from inventory write hooks
  // -----------------------------------------------------------------------

  /** Triggered after a UserItem entry is created or updated. */
  async recalculateOnItemEntry(itemId: string): Promise<void> {
    try {
      const item = await this.prisma.item.findUnique({
        where: { id: itemId },
        select: { id: true, collectionId: true },
      });
      if (!item) return;

      await Promise.all([
        this.recalculateItemPrices(itemId),
        this.recalculateItemRarity(itemId, item.collectionId),
        this.recalculateCollectionRarity(item.collectionId),
      ]);

      // Propagate tag rarity only if we can look up the tag cheaply
      const col = await this.prisma.collection.findUnique({
        where: { id: item.collectionId },
        select: { collectionTagId: true },
      });
      if (col?.collectionTagId) {
        await this.recalculateTagRarity(col.collectionTagId);
      }
    } catch (err) {
      this.logger.warn(`recalculateOnItemEntry(${itemId}) failed: ${String(err)}`);
    }
  }

  /** Triggered after a UserItemVersion entry is created or updated. */
  async recalculateOnItemVersionEntry(itemVersionId: string): Promise<void> {
    try {
      const version = await this.prisma.itemVersion.findUnique({
        where: { id: itemVersionId },
        select: { id: true, itemId: true },
      });
      if (!version) return;

      await Promise.all([
        this.recalculateItemVersionPrices(itemVersionId),
        this.recalculateItemVersionRarity(itemVersionId, version.itemId),
      ]);
      // Also update the parent item rarity so siblings are reflected
      await this.recalculateOnItemEntry(version.itemId);
    } catch (err) {
      this.logger.warn(`recalculateOnItemVersionEntry(${itemVersionId}) failed: ${String(err)}`);
    }
  }

  /** Triggered after a UserCollection entry is created or updated. */
  async recalculateOnCollectionEntry(collectionId: string): Promise<void> {
    try {
      await Promise.all([
        this.recalculateCollectionPrices(collectionId),
        this.recalculateCollectionRarity(collectionId),
      ]);

      const col = await this.prisma.collection.findUnique({
        where: { id: collectionId },
        select: { collectionTagId: true },
      });
      if (col?.collectionTagId) {
        await this.recalculateTagRarity(col.collectionTagId);
      }
    } catch (err) {
      this.logger.warn(`recalculateOnCollectionEntry(${collectionId}) failed: ${String(err)}`);
    }
  }

  // -----------------------------------------------------------------------
  // Price aggregation
  // -----------------------------------------------------------------------

  async recalculateItemPrices(itemId: string): Promise<void> {
    const agg = await this.prisma.userItem.aggregate({
      where: { ItemId: itemId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });

    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  async recalculateItemVersionPrices(itemVersionId: string): Promise<void> {
    const agg = await this.prisma.userItemVersion.aggregate({
      where: { ItemVersionId: itemVersionId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });

    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  async recalculateCollectionPrices(collectionId: string): Promise<void> {
    const agg = await this.prisma.userCollection.aggregate({
      where: { CollectionId: collectionId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  // -----------------------------------------------------------------------
  // Rarity calculation
  // -----------------------------------------------------------------------

  /**
   * Item rarity = P(item | collection)
   *   = count(UserItem where ItemId = itemId)
   *     / count(UserItem where item.collectionId = collectionId)
   * Falls back to uniform probability if no inventory data yet.
   */
  async recalculateItemRarity(itemId: string, collectionId: string): Promise<void> {
    const [itemCount, collectionTotal, collectionItemsTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { ItemId: itemId } }),
      this.prisma.userItem.count({ where: { item: { collectionId } } }),
      this.prisma.item.count({ where: { collectionId, suggestionStatus: 'APPROVED' } }),
    ]);

    let score: number;
    if (collectionTotal > 0) {
      score = itemCount / collectionTotal;
    } else {
      // No inventory yet — use catalog-based uniform probability
      score = collectionItemsTotal > 0 ? 1 / collectionItemsTotal : 1;
    }

    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * ItemVersion rarity = P(version | item)
   *   = count(UserItemVersion where ItemVersionId = versionId)
   *     / count(UserItemVersion where itemVersion.itemId = itemId)
   * Falls back to uniform probability if no inventory data yet.
   */
  async recalculateItemVersionRarity(itemVersionId: string, itemId: string): Promise<void> {
    const [versionCount, itemVersionTotal, totalVersionsInItem] = await Promise.all([
      this.prisma.userItemVersion.count({ where: { ItemVersionId: itemVersionId } }),
      this.prisma.userItemVersion.count({ where: { itemVersion: { itemId } } }),
      this.prisma.itemVersion.count({ where: { itemId, suggestionStatus: 'APPROVED' } }),
    ]);

    let score: number;
    if (itemVersionTotal > 0) {
      score = versionCount / itemVersionTotal;
    } else {
      score = totalVersionsInItem > 0 ? 1 / totalVersionsInItem : 1;
    }

    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * Collection rarity = compound probability:
   *   P(tag) × P(collection | tag)
   *   = (tagItems / globalItems) × (collectionItems / tagItems)
   *   = collectionItems / globalItems
   *
   * This naturally encodes the compound structure: a collection in a very
   * large tag (many items globally) will have a lower probability, while
   * a collection that is heavily catalogued stands out inside its tag.
   */
  async recalculateCollectionRarity(collectionId: string): Promise<void> {
    const [collectionTotal, globalTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { item: { collectionId } } }),
      this.prisma.userItem.count(),
    ]);

    let score: number;
    if (globalTotal > 0) {
      score = collectionTotal / globalTotal;
    } else {
      // No inventory at all — fall back to catalog-based weight
      const [colItems, allItems] = await Promise.all([
        this.prisma.item.count({ where: { collectionId } }),
        this.prisma.item.count(),
      ]);
      score = allItems > 0 ? colItems / allItems : 1;
    }

    // If the score is exactly 0 and there is real inventory globally,
    // this collection has no owned items — treat as uncommon/rare minimum
    if (score === 0 && globalTotal > 0) {
      const colItems = await this.prisma.item.count({ where: { collectionId } });
      const allItems = await this.prisma.item.count();
      score = allItems > 0 ? colItems / allItems : 0.01;
    }

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * Tag rarity = P(tag) = inventory items from this tag / all inventory items.
   */
  async recalculateTagRarity(tagId: string): Promise<void> {
    const [tagTotal, globalTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { item: { collection: { collectionTagId: tagId } } } }),
      this.prisma.userItem.count(),
    ]);

    let score: number;
    if (globalTotal > 0) {
      score = tagTotal / globalTotal;
    } else {
      const [tagCols, allCols] = await Promise.all([
        this.prisma.collection.count({ where: { collectionTagId: tagId } }),
        this.prisma.collection.count(),
      ]);
      score = allCols > 0 ? tagCols / allCols : 1;
    }

    await this.prisma.collectionTag.update({
      where: { id: tagId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }
}
