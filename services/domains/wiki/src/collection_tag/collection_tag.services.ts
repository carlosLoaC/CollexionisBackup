import { Injectable, Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { evaluateSuggestionSimilarity, rankDocumentsByQuerySimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';

@Injectable()
export class CollectionTagService {
  private readonly logger = new Logger(CollectionTagService.name);

  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.collectionTag.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string) {
    return this.prisma.collectionTag.findUnique({
      where: { id },
    });
  }

  async create(data: any, suggestedBy?: string) {
    const existing = await this.prisma.collectionTag.findMany({
      where: data.CollectionTypeId ? { collectionTypeId: data.CollectionTypeId } : undefined,
      select: {
        id: true,
        name: true,
        description: true,
        imageUrl: true,
        collectionTypeId: true,
        parentTagId: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        name: data.Name,
        description: data.Description,
        imageUrl: data.ImageUrl,
        collectionTypeId: data.CollectionTypeId,
        parentTagId: data.ParentTagId,
      },
      existing.map((entry) => ({
        id: entry.id,
        name: entry.name,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'collectionTag'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    return this.prisma.collectionTag.create({
      data: {
        name: data.Name,
        slug: data.Slug || this.generateSlug(data.Name),
        description: data.Description,
        imageUrl: data.ImageUrl,
        collectionTypeId: data.CollectionTypeId,
        parentTagId: data.ParentTagId,
        suggestedBy,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      },
    }).then((created) => {
      void registerCreationSuggestionWithGovernance({
        entityType: GovernanceEntityType.COLLECTION_TAG,
        tableName: 'CollectionTag',
        entityId: created.id,
        newValue: created.name,
        wikiStatus: creationState.status,
        actorId: suggestedBy ?? null,
      });
      return created;
    });
  }

  async update(id: string, data: any) {
    return this.prisma.collectionTag.update({
      where: { id },
      data: {
        name: data.Name,
        slug: data.Slug,
        description: data.Description,
        imageUrl: data.ImageUrl,
        collectionTypeId: data.CollectionTypeId,
        parentTagId: data.ParentTagId,
        updatedAt: new Date(),
      },
    });
  }

  async delete(id: string) {
    return this.prisma.collectionTag.delete({
      where: { id },
    });
  }

  async search(query: string, collectionTypeId?: string) {
    this.logger.log(`[CollectionTag Search] Searching with similarity: "${query}"`);

    try {
      const where = collectionTypeId ? { collectionTypeId } : undefined;
      const tags = await this.prisma.collectionTag.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      });

      if (!tags || tags.length === 0) {
        this.logger.log('[CollectionTag Search] No tags found');
        return {
          allowCreate: true,
          results: [],
          queryText: query,
          highestScore: 0,
        };
      }

      const similarTags = rankDocumentsByQuerySimilarity(query, tags as any[], (tag: any) =>
        `${tag.name} ${tag.description || ''}`.trim(),
      );

      const highestScore = similarTags.length > 0 ? similarTags[0].similarity_score : 0;
      const allowCreate = highestScore < 0.5;

      this.logger.log(`[CollectionTag Search] Found ${similarTags.length} results, highest score: ${highestScore}`);

      return {
        allowCreate,
        results: similarTags.slice(0, 10),
        queryText: query,
        highestScore,
      };
    } catch (error) {
      this.logger.error('[CollectionTag Search] Database error:', error);
      return {
        allowCreate: true,
        results: [],
        queryText: query,
        highestScore: 0,
      };
    }
  }

  private basicSearchTags(tags: any[], query: string) {
    const lowerQuery = query.toLowerCase();
    const results = tags
      .map((tag: any) => {
        let score = 0;
        if (tag.name.toLowerCase().includes(lowerQuery)) score = 0.8;
        if (tag.name.toLowerCase() === lowerQuery) score = 1.0;
        return { ...tag, similarity_score: score };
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
