import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { calculateRarityFromSignals, calculateValueSummary } from '../algorithms/rarity-valuation.util';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { attachCatalogImages, buildCatalogImagesPayload, hasCatalogImageMutation } from '../wiki-image.util';
import { evaluateSuggestionSimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';
import { resilientPost } from '../utils/resilient-fetch';

const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';
const INVENTORY_API_URL = process.env.INVENTORY_API_URL || 'http://localhost:3012';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';
const ITEM_VERSION_INCLUDE = {
  item: {
    include: {
      collection: {
        include: {
          publisher: true,
          collectionTag: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class ItemVersionService {
  private readonly logger = new Logger(ItemVersionService.name);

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
    const parentItem = await this.prisma.item.findUnique({
      where: { id: data.ItemId },
      select: {
        year: true,
        collection: {
          select: { year: true },
        },
      },
    });
    const requestedYear = Number(data?.Year);
    const resolvedVersionYear = Number.isFinite(requestedYear)
      ? Math.trunc(requestedYear)
      : (parentItem?.year ?? parentItem?.collection?.year ?? null);

    const existing = await this.prisma.itemVersion.findMany({
      where: { itemId: data.ItemId },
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
        itemId: data.ItemId,
        versionName: data.VersionName,
        versionCode: data.VersionCode,
        description: data.Description,
        colorVariant: data.ColorVariant,
        finish: data.Finish,
        serialNumberRange: data.SerialNumberRange,
        autographDetails: data.AutographDetails,
        gradingService: data.GradingService,
        gradeValue: data.GradeValue,
        estimatedValue: data.EstimatedValue,
        currency: data.Currency,
        numberingType: data.NumberingType,
        numberingRange: data.NumberingRange,
        rarity: data.Rarity,
        metadata: data.Metadata,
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
        Number(data.EstimatedValue ?? 0),
      ],
    );

    const computedRarity = await calculateRarityFromSignals(this.prisma, {
      totalOwners: 0,
      totalListings: 0,
      popularityScore: 0,
      estimatedValue: Number(data.EstimatedValue ?? valueSummary.avg ?? 0),
    });

    const version = await this.prisma.itemVersion.create({
      data: {
        itemId: data.ItemId,
        versionName: data.VersionName,
        versionCode: data.VersionCode || '',
        slug: data.Slug || this.generateSlug(data.VersionName),
        description: data.Description,
        imageUrl: data.ImageUrl,
        rarity: data.Rarity || computedRarity,
        year: resolvedVersionYear,
        colorVariant: data.ColorVariant,
        finish: data.Finish,
        serialNumberRange: data.SerialNumberRange,
        autographDetails: data.AutographDetails,
        gradingService: data.GradingService,
        gradeValue: data.GradeValue,
        estimatedValue: data.EstimatedValue,
        currency: data.Currency ?? 'USD',
        metadata: {
          ...(data.Metadata ?? {}),
          valueSummary,
          rarityComputed: computedRarity,
        },
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
        numberingType: data.NumberingType,
        numberingRange: data.NumberingRange,
      },
      include: ITEM_VERSION_INCLUDE,
    });

    await this.syncVersionCatalogImages(version.id, data);
    void registerCreationSuggestionWithGovernance({
      entityType: GovernanceEntityType.ITEM_VERSION,
      tableName: 'ItemVersion',
      entityId: version.id,
      newValue: version.versionName ?? version.id,
      wikiStatus: creationState.status,
      actorId: userId ?? null,
    });
    const refreshedVersion = await this.prisma.itemVersion.findUnique({ where: { id: version.id }, include: ITEM_VERSION_INCLUDE });

    // When a brand-new ItemVersion is auto-approved (no governance vote
    // required), every existing UserItem of the parent Item that is NOT yet
    // pinned to a specific ItemVersionId must be flagged for reclassification
    // so the owner can pick the right variant. Mirrors the `New` aura/pulse
    // pattern in mobile via the `Unclassified` ownership status.
    if (creationState.status === SuggestionStatus.APPROVED) {
      void this.notifyInventoryReclassification(data.ItemId, version.id, userId).catch((err) =>
        this.logger.warn(
          `[itemVersion.create] reclassification dispatch failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }

    return this.enrichVersion(refreshedVersion);
  }

  /**
   * Fire-and-forget call to inventory service to flag UserItems of `itemId`
   * as `Unclassified`. Never throws — failure is logged and ignored so the
   * wiki create flow stays atomic from the caller's perspective.
   */
  private async notifyInventoryReclassification(
    itemId: string,
    itemVersionId: string,
    actorId?: string,
  ): Promise<void> {
    if (!INVENTORY_API_URL) return;
    const url = `${INVENTORY_API_URL.replace(/\/$/, '')}/api/inventory/user-items/internal/mark-reclassification`;
    const headers: Record<string, string> = {};
    if (SYSTEM_API_KEY) headers['x-system-key'] = SYSTEM_API_KEY;

    try {
      const response = await resilientPost(
        url,
        { itemId, itemVersionId, actorId: actorId ?? null },
        { headers, label: 'wiki.itemVersion->inventory.markReclassification', logger: this.logger },
      );
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(
          `[itemVersion.create] inventory reclassification responded ${response.status}: ${text}`,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[itemVersion.create] inventory reclassification failed after retries: ${message}`);
    }
  }

  async update(id: string, data: any) {
    await this.prisma.itemVersion.update({
      where: { id },
      data: {
        versionName: data.VersionName,
        versionCode: data.VersionCode,
        slug: data.Slug,
        description: data.Description,
        imageUrl: data.ImageUrl,
        rarity: data.Rarity,
        year: data.Year,
        colorVariant: data.ColorVariant,
        finish: data.Finish,
        serialNumberRange: data.SerialNumberRange,
        autographDetails: data.AutographDetails,
        gradingService: data.GradingService,
        gradeValue: data.GradeValue,
        estimatedValue: data.EstimatedValue,
        currency: data.Currency,
        metadata: data.Metadata,
        updatedAt: new Date(),
        numberingType: data.NumberingType,
        numberingRange: data.NumberingRange,
      },
    });

    await this.syncVersionCatalogImages(id, data);
    const updatedVersion = await this.prisma.itemVersion.findUnique({ where: { id }, include: ITEM_VERSION_INCLUDE });
    return this.enrichVersion(updatedVersion);
  }

  async updateWithSuggestionLogic(id: string, data: any, actorId?: string) {
    const current = await this.prisma.itemVersion.findUnique({
      where: { id },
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
              entityType: 'ITEM_VERSION',
              tableName: 'ItemVersion',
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
              label: 'wiki.itemVersion->governance.suggestions(imageUrl)',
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
            entityType: 'ITEM_VERSION',
            tableName: 'ItemVersion',
            fieldName: s.field,
            entityId: id,
            oldValue: toGovernanceValue(s.currentValue),
            newValue: toGovernanceValue(s.proposedValue),
          },
          {
            headers: actorId ? { 'X-Actor-Id': actorId } : {},
            label: `wiki.itemVersion->governance.suggestions(${s.field})`,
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
    const primaryImage = images.find((image) => image.isPrimary) || images[0];
    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: { imageUrl: primaryImage?.url ?? null },
    });
  }

  private enrichVersion(version: any) {
    return attachCatalogImages(version);
  }
}
