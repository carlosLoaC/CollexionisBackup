import { BadRequestException, Injectable } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { attachCatalogImages, buildCatalogImagesPayload, hasCatalogImageMutation } from '../wiki-image.util';
import { evaluateSuggestionSimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';

const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';
const IMAGE_ORDER_BY = [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }, { createdAt: 'asc' as const }];
const ITEM_INCLUDE = {
  catalogImages: { orderBy: IMAGE_ORDER_BY },
  versions: {
    orderBy: { createdAt: 'desc' as const },
    include: { catalogImages: { orderBy: IMAGE_ORDER_BY } },
  },
};

@Injectable()
export class ItemService {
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
    const existing = await this.prisma.item.findMany({
      where: { collectionId: data.collectionId },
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
        collectionId: data.collectionId,
        name: data.name,
        number: data.number,
        description: data.description,
        rarity: data.rarity,
        subset: data.subset,
        isChase: data.isChase,
        isPromo: data.isPromo,
        isError: data.isError,
        metadata: data.metadata,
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
        collectionId: data.collectionId,
        name: data.name,
        slug: data.slug || this.generateSlug(data.name),
        description: data.description,
        number: data.number,
        rarity: data.rarity,
        imageUrl: data.imageUrl,
        subset: data.subset,
        isChase: data.isChase ?? false,
        isPromo: data.isPromo ?? false,
        isError: data.isError ?? false,
        metadata: data.metadata ?? {},
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      },
      include: ITEM_INCLUDE,
    });

    await this.syncItemCatalogImages(item.id, data);
    const refreshedItem = await this.prisma.item.findUnique({ where: { id: item.id }, include: ITEM_INCLUDE });
    return this.enrichItem(refreshedItem);
  }

  async update(id: string, data: any) {
    await this.prisma.item.update({
      where: { id },
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        number: data.number,
        rarity: data.rarity,
        imageUrl: data.imageUrl,
        subset: data.subset,
        isChase: data.isChase,
        isPromo: data.isPromo,
        isError: data.isError,
        metadata: data.metadata,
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
      include: { catalogImages: { orderBy: IMAGE_ORDER_BY } },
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
      const hasExistingCatalogImage = Boolean(current.imageUrl || current.catalogImages?.length);

      if (!hasExistingCatalogImage) {
        directCatalogImageUpdate = {
          imageUrl: catalogImages[0]?.url,
          primaryImageUrl: catalogImages[0]?.url,
          catalogImages,
        };
      } else {
        try {
          const response = await fetch(`${GOVERNANCE_URL}/api/governance/suggestions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(actorId ? { 'X-Actor-Id': actorId } : {}),
            },
            // Render cold-start safe (~60s wake) for inter-service call.
            signal: AbortSignal.timeout(90_000),
            body: JSON.stringify({
              entityType: 'ITEM',
              tableName: 'Item',
              fieldName: 'catalogImages',
              entityId: id,
              oldValue: current.imageUrl || null,
              newValue: catalogImages[0]?.url || null,
              payload: {
                operation: 'REPLACE_CATALOG_IMAGES',
                catalogImages,
              },
            }),
          });

          if (!response.ok) {
            const details = await response.text().catch(() => '');
            governanceErrors.push(`catalogImages: ${response.status}${details ? ` ${details}` : ''}`);
          }
        } catch (e) {
          governanceErrors.push(`catalogImages: ${e instanceof Error ? e.message : 'request failed'}`);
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
        const response = await fetch(`${GOVERNANCE_URL}/api/governance/suggestions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(actorId ? { 'X-Actor-Id': actorId } : {}),
          },
          // Render cold-start safe (~60s wake) for inter-service call.
          signal: AbortSignal.timeout(90_000),
          body: JSON.stringify({
            entityType: 'ITEM',
            tableName: 'Item',
            fieldName: s.field,
            entityId: id,
            oldValue: toGovernanceValue(s.currentValue),
            newValue: toGovernanceValue(s.proposedValue),
          }),
        });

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
    await this.prisma.itemImage.deleteMany({ where: { itemId } });

    if (!images.length) {
      await this.prisma.item.update({ where: { id: itemId }, data: { imageUrl: null } });
      return;
    }

    await this.prisma.itemImage.createMany({
      data: images.map((image) => ({
        itemId,
        url: image.url,
        thumbnailUrl: image.thumbnailUrl,
        altText: image.altText,
        caption: image.caption,
        sortOrder: image.sortOrder,
        isPrimary: image.isPrimary,
      })),
    });

    const primaryImage = images.find((image) => image.isPrimary) || images[0];
    await this.prisma.item.update({ where: { id: itemId }, data: { imageUrl: primaryImage?.url || null } });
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
