import { Injectable, Logger } from '@nestjs/common';
import { MetadataType, SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { evaluateSuggestionSimilarity, rankDocumentsByQuerySimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';

@Injectable()
export class CollectionTypeService {
  private readonly logger = new Logger(CollectionTypeService.name);

  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.collectionType.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string) {
    return this.prisma.collectionType.findUnique({
      where: { id },
    });
  }

  async create(data: any, suggestedBy?: string) {
    const existing = await this.prisma.collectionType.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        metadataType: true,
        metadataSchema: true,
        supportsContainer: true,
        defaultContainerType: true,
        defaultNumberingType: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        name: data.Name,
        description: data.Description,
        metadataType: data.MetadataType,
        metadataSchema: data.MetadataSchema,
        supportsContainer: data.SupportsContainer,
        defaultContainerType: data.DefaultContainerType,
        defaultNumberingType: data.DefaultNumberingType,
      },
      existing.map((entry) => ({
        id: entry.id,
        name: entry.name,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'collectionType'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    let metadataType: MetadataType = MetadataType.OTHER;

    if (data.MetadataType) {
      const typeValue = data.MetadataType.toUpperCase().replace(/-/g, '_');
      metadataType = (MetadataType as any)[typeValue] || MetadataType.OTHER;
    }

    return this.prisma.collectionType.create({
      data: {
        name: data.Name,
        slug: data.Slug || this.generateSlug(data.Name),
        description: data.Description,
        iconUrl: data.IconUrl,
        metadataType,
        metadataSchema: data.MetadataSchema ?? {},
        supportsContainer: data.SupportsContainer ?? false,
        defaultContainerType: data.DefaultContainerType || null,
        ...(data.DefaultNumberingType ? { defaultNumberingType: data.DefaultNumberingType } : {}),
        suggestedBy,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      },
    }).then((created) => {
      // Fire-and-forget governance registration so non-APPROVED entities
      // enter the voting/escalation lifecycle.
      void registerCreationSuggestionWithGovernance({
        entityType: GovernanceEntityType.COLLECTION_TYPE,
        tableName: 'CollectionType',
        entityId: created.id,
        newValue: created.name,
        wikiStatus: creationState.status,
        actorId: suggestedBy ?? null,
      });
      return created;
    });
  }

  async update(id: string, data: any) {
    return this.prisma.collectionType.update({
      where: { id },
      data: {
        name: data.Name,
        slug: data.Slug,
        description: data.Description,
        metadataType: data.MetadataType,
        metadataSchema: data.MetadataSchema,
        updatedAt: new Date(),
      },
    });
  }

  async delete(id: string) {
    return this.prisma.collectionType.delete({
      where: { id },
    });
  }

  async search(query: string) {
    this.logger.log(`[CollectionType Search] Searching with similarity: "${query}"`);

    try {
      const types = await this.prisma.collectionType.findMany({
        orderBy: { createdAt: 'desc' },
      });

      if (!types || types.length === 0) {
        this.logger.log('[CollectionType Search] No types found');
        return {
          allowCreate: true,
          results: [],
          queryText: query,
          highestScore: 0,
        };
      }

      const similarTypes = rankDocumentsByQuerySimilarity(query, types as any[], (type: any) =>
        `${type.name} ${type.description || ''} ${type.metadataType || ''}`.trim(),
      );

      const highestScore = similarTypes.length > 0 ? similarTypes[0].similarity_score : 0;
      const allowCreate = highestScore < 0.5;

      this.logger.log(`[CollectionType Search] Found ${similarTypes.length} results, highest score: ${highestScore}`);

      return {
        allowCreate,
        results: similarTypes.slice(0, 10),
        queryText: query,
        highestScore,
      };
    } catch (error) {
      this.logger.error('[CollectionType Search] Database error:', error);
      return {
        allowCreate: true,
        results: [],
        queryText: query,
        highestScore: 0,
      };
    }
  }

  private basicSearchTypes(types: any[], query: string) {
    const lowerQuery = query.toLowerCase();
    const results = types
      .map((type: any) => {
        let score = 0;
        if (type.name.toLowerCase().includes(lowerQuery)) score = 0.8;
        if (type.name.toLowerCase() === lowerQuery) score = 1.0;
        return { ...type, similarity_score: score };
      })
      .filter((t: any) => t.similarity_score > 0)
      .sort((a: any, b: any) => b.similarity_score - a.similarity_score);

    const highestScore = results.length > 0 ? results[0].similarity_score : 0;
    return {
      allowCreate: highestScore < 0.85,
      results: results.slice(0, 10),
      queryText: query,
      highestScore,
    };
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
