import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { calculateRarityFromSignals } from '../algorithms/rarity-valuation.util';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { attachCatalogImages, buildCatalogImagesPayload, hasCatalogImageMutation } from '../wiki-image.util';
import { evaluateSuggestionSimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';
import { resilientPost } from '../utils/resilient-fetch';

const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';
const ITEM_INCLUDE = {
  versions: {
    orderBy: { createdAt: 'desc' as const },
  },
  collection: {
    include: {
      publisher: true,
      collectionTag: true,
    },
  },
};

@Injectable()
export class ItemService {
  private readonly logger = new Logger(ItemService.name);

  constructor(private prisma: PrismaService) {}

  async findAll(collectionId: string) {
    const items = await this.prisma.item.findMany({
      where: { collectionId },
      include: ITEM_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return items.map((item) => this.enrichItem(item));
  }

  async findById(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: ITEM_INCLUDE,
    });
    return this.enrichItem(item);
  }

  async create(data: any, userId?: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: data.CollectionId },
      select: { year: true },
    });
    const requestedYear = Number(data?.Year);
    const resolvedItemYear = Number.isFinite(requestedYear)
      ? Math.trunc(requestedYear)
      : (collection?.year ?? null);
    const incomingMetadata = data.Metadata && typeof data.Metadata === 'object' ? data.Metadata : {};
    const metadataWithCollectionYear = {
      ...incomingMetadata,
      ...(incomingMetadata?.collectionYear === undefined && collection?.year !== undefined
        ? { collectionYear: collection.year }
        : {}),
    };

    const existing = await this.prisma.item.findMany({
      where: { collectionId: data.CollectionId },
      select: {
        id: true,
        name: true,
        number: true,
        description: true,
        rarity: true,
        subset: true,
        isChase: true,
        isPromo: true,
        isError: true,
        metadata: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        collectionId: data.CollectionId,
        name: data.Name,
        number: data.Number,
        description: data.Description,
        rarity: data.Rarity,
        subset: data.Subset,
        isChase: data.IsChase,
        isPromo: data.IsPromo,
        isError: data.IsError,
        metadata: metadataWithCollectionYear,
      },
      existing.map((entry) => ({
        id: entry.id,
        name: entry.name,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'item'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    const item = await this.prisma.item.create({
      data: {
        collectionId: data.CollectionId,
        name: data.Name,
        slug: data.Slug || this.generateSlug(data.Name),
        description: data.Description,
        number: data.Number,
        rarity: data.Rarity,
        imageUrl: data.ImageUrl,
        subset: data.Subset,
        isChase: data.IsChase ?? false,
        isPromo: data.IsPromo ?? false,
        isError: data.IsError ?? false,
        year: resolvedItemYear,
        metadata: metadataWithCollectionYear,
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      },
      include: ITEM_INCLUDE,
    });

    // Initial rarity computation based on starting signals (all zero) — gives the
    // highest bucket and is recomputed later via aggregation cascade.
    if (!data.Rarity) {
      try {
        const initialRarity = await calculateRarityFromSignals(this.prisma, {
          totalOwners: 0, totalListings: 0, popularityScore: 0, estimatedValue: 0,
        });
        await this.prisma.item.update({
          where: { id: item.id },
          data: { rarity: initialRarity as any, rarityScoreUpdatedAt: new Date() },
        });
      } catch {
        /* non-fatal */
      }
    }

    await this.syncItemCatalogImages(item.id, data);
    void registerCreationSuggestionWithGovernance({
      entityType: GovernanceEntityType.ITEM,
      tableName: 'Item',
      entityId: item.id,
      newValue: item.name,
      wikiStatus: creationState.status,
      actorId: userId ?? null,
    });
    const refreshedItem = await this.prisma.item.findUnique({ where: { id: item.id }, include: ITEM_INCLUDE });
    return this.enrichItem(refreshedItem);
  }

  async update(id: string, data: any) {
    await this.prisma.item.update({
      where: { id },
      data: {
        name: data.Name,
        slug: data.Slug,
        description: data.Description,
        number: data.Number,
        rarity: data.Rarity,
        imageUrl: data.ImageUrl,
        subset: data.Subset,
        isChase: data.IsChase,
        isPromo: data.IsPromo,
        isError: data.IsError,
        year: data.Year,
        metadata: data.Metadata,
        updatedAt: new Date(),
      },
    });

    await this.syncItemCatalogImages(id, data);
    const updatedItem = await this.prisma.item.findUnique({ where: { id }, include: ITEM_INCLUDE });
    return this.enrichItem(updatedItem);
  }

  async delete(id: string) {
    return this.prisma.item.delete({
      where: { id },
    });
  }

  async updateWithSuggestionLogic(id: string, data: any, actorId?: string) {
    const current = await this.prisma.item.findUnique({
      where: { id },
    });
    if (!current) throw new BadRequestException(`Item ${id} not found`);

    const fields = ['name', 'description', 'number', 'rarity', 'imageUrl', 'subset'];

    const directUpdates: Record<string, any> = {};
    const suggestions: { field: string; currentValue: any; proposedValue: any }[] = [];

    for (const field of fields) {
      if (data[field] === undefined || data[field] === null) continue;
      const currentVal = (current as any)[field];
      const hasExisting = currentVal != null && currentVal !== '';
      if (!hasExisting) {
        directUpdates[field] = data[field];
      } else {
        suggestions.push({ field, currentValue: currentVal, proposedValue: data[field] });
      }
    }

    const governanceErrors: string[] = [];
    let directCatalogImageUpdate: Record<string, unknown> | undefined;

    if (hasCatalogImageMutation(data)) {
      const catalogImages = buildCatalogImagesPayload(data);
      const hasExistingCatalogImage = Boolean(current.imageUrl);

      if (!hasExistingCatalogImage) {
        directCatalogImageUpdate = {
          imageUrl: catalogImages[0]?.url,
          primaryImageUrl: catalogImages[0]?.url,
        };
      } else {
        try {
          const response = await resilientPost(
            `${GOVERNANCE_URL}/api/governance/suggestions`,
            {
              entityType: 'ITEM',
              tableName: 'Item',
              fieldName: 'imageUrl',
              entityId: id,
              oldValue: current.imageUrl || null,
              newValue: catalogImages[0]?.url || null,
              payload: {
                operation: 'REPLACE_PRIMARY_IMAGE',
                imageUrl: catalogImages[0]?.url || null,
              },
            },
            {
              headers: actorId ? { 'X-Actor-Id': actorId } : {},
              label: 'wiki.item->governance.suggestions(imageUrl)',
              logger: this.logger,
            },
          );

          if (!response.ok) {
            const details = await response.text().catch(() => '');
            governanceErrors.push(`imageUrl: ${response.status}${details ? ` ${details}` : ''}`);
          }
        } catch (e) {
          governanceErrors.push(`imageUrl: ${e instanceof Error ? e.message : 'request failed'}`);
        }
      }
    }

    const toGovernanceValue = (value: unknown): string | undefined => {
      if (value === null || value === undefined) return undefined;
      const normalized = String(value).trim();
      return normalized.length > 0 ? normalized : undefined;
    };

    for (const s of suggestions) {
      try {
        const response = await resilientPost(
          `${GOVERNANCE_URL}/api/governance/suggestions`,
          {
            entityType: 'ITEM',
            tableName: 'Item',
            fieldName: s.field,
            entityId: id,
            oldValue: toGovernanceValue(s.currentValue),
            newValue: toGovernanceValue(s.proposedValue),
          },
          {
            headers: actorId ? { 'X-Actor-Id': actorId } : {},
            label: `wiki.item->governance.suggestions(${s.field})`,
            logger: this.logger,
          },
        );

        if (!response.ok) {
          const details = await response.text().catch(() => '');
          governanceErrors.push(`${s.field}: ${response.status}${details ? ` ${details}` : ''}`);
        }
      } catch (e) {
        governanceErrors.push(`${s.field}: ${e instanceof Error ? e.message : 'request failed'}`);
      }
    }

    if (governanceErrors.length > 0) {
      throw new BadRequestException(
        `No se pudieron registrar algunas sugerencias en governance: ${governanceErrors.join(' | ')}`,
      );
    }

    if (Object.keys(directUpdates).length > 0) {
      await this.update(id, directUpdates);
    }

    if (directCatalogImageUpdate) {
      await this.update(id, directCatalogImageUpdate);
    }

    const updatedItem = await this.prisma.item.findUnique({
      where: { id },
      include: ITEM_INCLUDE,
    });
    return this.enrichItem(updatedItem);
  }

  private async syncItemCatalogImages(itemId: string, data: any): Promise<void> {
    if (!hasCatalogImageMutation(data)) return;

    const images = buildCatalogImagesPayload(data);
    const primaryImage = images.find((image) => image.isPrimary) || images[0];
    await this.prisma.item.update({
      where: { id: itemId },
      data: { imageUrl: primaryImage?.url ?? null },
    });
  }

  private enrichVersion(version: any) {
    return attachCatalogImages(version);
  }

  private enrichItem(item: any) {
    if (!item) return item;
    const enrichedItem = attachCatalogImages(item) as any;
    if (Array.isArray(enrichedItem?.versions)) {
      enrichedItem.versions = enrichedItem.versions.map((version: any) => this.enrichVersion(version));
    }
    return enrichedItem;
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '')
      .replace(/-+/g, '-');
  }
}
