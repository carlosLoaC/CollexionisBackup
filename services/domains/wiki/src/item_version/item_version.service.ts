import { BadRequestException, Injectable } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { calculateRarityFromSignals, calculateValueSummary } from '../algorithms/rarity-valuation.util';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { attachCatalogImages, buildCatalogImagesPayload, hasCatalogImageMutation } from '../wiki-image.util';
import { evaluateSuggestionSimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';

const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';
const IMAGE_ORDER_BY = [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }, { createdAt: 'asc' as const }];
const ITEM_VERSION_INCLUDE = {
  catalogImages: { orderBy: IMAGE_ORDER_BY },
};

@Injectable()
export class ItemVersionService {
  constructor(private prisma: PrismaService) {}

  async findAll(itemId: string) {
    const versions = await this.prisma.itemVersion.findMany({
      where: { itemId },
      include: ITEM_VERSION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return versions.map((version) => this.enrichVersion(version));
  }

  async findById(id: string) {
    const version = await this.prisma.itemVersion.findUnique({
      where: { id },
      include: ITEM_VERSION_INCLUDE,
    });
    return this.enrichVersion(version);
  }

  async create(data: any, userId?: string) {
    const existing = await this.prisma.itemVersion.findMany({
      where: { itemId: data.itemId },
      select: {
        id: true,
        versionName: true,
        versionCode: true,
        description: true,
        colorVariant: true,
        finish: true,
        serialNumberRange: true,
        autographDetails: true,
        gradingService: true,
        gradeValue: true,
        estimatedValue: true,
        currency: true,
        numberingType: true,
        numberingRange: true,
        rarity: true,
        metadata: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        itemId: data.itemId,
        versionName: data.versionName,
        versionCode: data.versionCode,
        description: data.description,
        colorVariant: data.colorVariant,
        finish: data.finish,
        serialNumberRange: data.serialNumberRange,
        autographDetails: data.autographDetails,
        gradingService: data.gradingService,
        gradeValue: data.gradeValue,
        estimatedValue: data.estimatedValue,
        currency: data.currency,
        numberingType: data.numberingType,
        numberingRange: data.numberingRange,
        rarity: data.rarity,
        metadata: data.metadata,
      },
      existing.map((entry) => ({
        id: entry.id,
        name: entry.versionName,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'itemVersion'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    const valueSummary = await calculateValueSummary(
      this.prisma,
      [
        ...existing.map((entry) => Number(entry.estimatedValue ?? 0)),
        Number(data.estimatedValue ?? 0),
      ],
    );

    const computedRarity = await calculateRarityFromSignals(this.prisma, {
      totalOwners: 0,
      totalListings: 0,
      popularityScore: 0,
      estimatedValue: Number(data.estimatedValue ?? valueSummary.avg ?? 0),
    });

    const version = await this.prisma.itemVersion.create({
      data: {
        itemId: data.itemId,
        versionName: data.versionName,
        versionCode: data.versionCode || '',
        slug: data.slug || this.generateSlug(data.versionName),
        description: data.description,
        imageUrl: data.imageUrl,
        rarity: data.rarity || computedRarity,
        colorVariant: data.colorVariant,
        finish: data.finish,
        serialNumberRange: data.serialNumberRange,
        autographDetails: data.autographDetails,
        gradingService: data.gradingService,
        gradeValue: data.gradeValue,
        estimatedValue: data.estimatedValue,
        currency: data.currency ?? 'USD',
        metadata: {
          ...(data.metadata ?? {}),
          valueSummary,
          rarityComputed: computedRarity,
        },
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
        numberingType: data.numberingType,
        numberingRange: data.numberingRange,
      },
      include: ITEM_VERSION_INCLUDE,
    });

    await this.syncVersionCatalogImages(version.id, data);
    const refreshedVersion = await this.prisma.itemVersion.findUnique({ where: { id: version.id }, include: ITEM_VERSION_INCLUDE });
    return this.enrichVersion(refreshedVersion);
  }

  async update(id: string, data: any) {
    await this.prisma.itemVersion.update({
      where: { id },
      data: {
        versionName: data.versionName,
        versionCode: data.versionCode,
        slug: data.slug,
        description: data.description,
        imageUrl: data.imageUrl,
        rarity: data.rarity,
        colorVariant: data.colorVariant,
        finish: data.finish,
        serialNumberRange: data.serialNumberRange,
        autographDetails: data.autographDetails,
        gradingService: data.gradingService,
        gradeValue: data.gradeValue,
        estimatedValue: data.estimatedValue,
        currency: data.currency,
        metadata: data.metadata,
        updatedAt: new Date(),
        numberingType: data.numberingType,
        numberingRange: data.numberingRange,
      },
    });

    await this.syncVersionCatalogImages(id, data);
    const updatedVersion = await this.prisma.itemVersion.findUnique({ where: { id }, include: ITEM_VERSION_INCLUDE });
    return this.enrichVersion(updatedVersion);
  }

  async updateWithSuggestionLogic(id: string, data: any, actorId?: string) {
    const current = await this.prisma.itemVersion.findUnique({
      where: { id },
      include: { catalogImages: { orderBy: IMAGE_ORDER_BY } },
    });
    if (!current) throw new BadRequestException(`ItemVersion ${id} not found`);

    const fields = ['versionName', 'versionCode', 'description', 'imageUrl', 'rarity',
      'colorVariant', 'finish', 'serialNumberRange', 'autographDetails', 'gradingService',
      'gradeValue', 'estimatedValue', 'currency', 'numberingType', 'numberingRange'];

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
              entityType: 'ITEM_VERSION',
              tableName: 'ItemVersion',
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
            entityType: 'ITEM_VERSION',
            tableName: 'ItemVersion',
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

    const updatedVersion = await this.prisma.itemVersion.findUnique({ where: { id }, include: ITEM_VERSION_INCLUDE });
    return this.enrichVersion(updatedVersion);
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '')
      .replace(/-+/g, '-');
  }

  async delete(id: string) {
    return this.prisma.itemVersion.delete({
      where: { id },
    });
  }

  private async syncVersionCatalogImages(itemVersionId: string, data: any): Promise<void> {
    if (!hasCatalogImageMutation(data)) return;

    const images = buildCatalogImagesPayload(data);
    await this.prisma.itemVersionImage.deleteMany({ where: { itemVersionId } });

    if (!images.length) {
      await this.prisma.itemVersion.update({ where: { id: itemVersionId }, data: { imageUrl: null } });
      return;
    }

    await this.prisma.itemVersionImage.createMany({
      data: images.map((image) => ({
        itemVersionId,
        url: image.url,
        thumbnailUrl: image.thumbnailUrl,
        altText: image.altText,
        caption: image.caption,
        sortOrder: image.sortOrder,
        isPrimary: image.isPrimary,
      })),
    });

    const primaryImage = images.find((image) => image.isPrimary) || images[0];
    await this.prisma.itemVersion.update({ where: { id: itemVersionId }, data: { imageUrl: primaryImage?.url || null } });
  }

  private enrichVersion(version: any) {
    return attachCatalogImages(version);
  }
}
