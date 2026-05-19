import { Injectable, Logger } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { evaluateSuggestionSimilarity, rankDocumentsByQuerySimilarity } from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';

@Injectable()
export class PublisherService {
  private readonly logger = new Logger(PublisherService.name);

  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.publisher.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { collections: true },
        },
      },
    });
  }

  async findById(id: string) {
    return this.prisma.publisher.findUnique({
      where: { id },
      include: {
        collections: {
          select: {
            id: true,
            name: true,
            slug: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: { collections: true },
        },
      },
    });
  }

  async create(data: any, userId?: string) {
    const existing = await this.prisma.publisher.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        websiteUrl: true,
        countryCode: true,
        foundedYear: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        name: data.Name,
        description: data.Description,
        websiteUrl: data.WebsiteUrl,
        countryCode: data.CountryCode,
        foundedYear: data.FoundedYear,
      },
      existing.map((entry) => ({
        id: entry.id,
        name: entry.name,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'publisher'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    let organizationId = data.OrganizationId;

    if (!organizationId) {
      const org = await this.prisma.organization.create({
        data: {
          legalName: data.Name,
          publicName: data.Name,
          organizationType: 'COMPANY',
          status: 'PENDING',
        },
      });
      organizationId = org.id;
    }

    return this.prisma.publisher.create({
      data: {
        organizationId,
        name: data.Name,
        slug: data.Slug || this.generateSlug(data.Name),
        description: data.Description,
        logoUrl: data.LogoUrl,
        websiteUrl: data.WebsiteUrl,
        countryCode: data.CountryCode,
        foundedYear: data.FoundedYear ? parseInt(data.FoundedYear, 10) : null,
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      },
    }).then((created) => {
      void registerCreationSuggestionWithGovernance({
        entityType: GovernanceEntityType.PUBLISHER,
        tableName: 'Publisher',
        entityId: created.id,
        newValue: created.name,
        wikiStatus: creationState.status,
        actorId: userId ?? null,
      });
      return created;
    });
  }

  async update(id: string, data: any) {
    return this.prisma.publisher.update({
      where: { id },
      data: {
        name: data.Name,
        slug: data.Slug,
        description: data.Description,
        logoUrl: data.LogoUrl,
        websiteUrl: data.WebsiteUrl,
        countryCode: data.CountryCode,
        foundedYear: data.FoundedYear,
        updatedAt: new Date(),
      },
    });
  }

  async delete(id: string) {
    return this.prisma.publisher.delete({
      where: { id },
    });
  }

  async search(query: string) {
    this.logger.log(`[Publisher Search] Searching with similarity: "${query}"`);

    try {
      const publishers = await this.prisma.publisher.findMany({
        orderBy: { createdAt: 'desc' },
      });

      if (!publishers || publishers.length === 0) {
        this.logger.log('[Publisher Search] No publishers found');
        return {
          allowCreate: true,
          results: [],
          queryText: query,
          highestScore: 0,
        };
      }

      const similarPublishers = rankDocumentsByQuerySimilarity(query, publishers as any[], (pub: any) =>
        `${pub.name} ${pub.description || ''} ${pub.websiteUrl || ''} ${pub.countryCode || ''} ${pub.foundedYear || ''}`.trim(),
      );

      const highestScore = similarPublishers.length > 0 ? similarPublishers[0].similarity_score : 0;
      const allowCreate = highestScore < 0.5;

      this.logger.log(`[Publisher Search] Found ${similarPublishers.length} results, highest score: ${highestScore}`);

      return {
        allowCreate,
        results: similarPublishers.slice(0, 10),
        queryText: query,
        highestScore,
      };
    } catch (error) {
      this.logger.error('[Publisher Search] Database error:', error);
      return {
        allowCreate: true,
        results: [],
        queryText: query,
        highestScore: 0,
      };
    }
  }

  private basicSearchPublishers(publishers: any[], query: string) {
    const lowerQuery = query.toLowerCase();
    const results = publishers
      .map((pub: any) => {
        let score = 0;
        if (pub.name.toLowerCase().includes(lowerQuery)) score = 0.8;
        if (pub.name.toLowerCase() === lowerQuery) score = 1.0;
        return { ...pub, similarity_score: score };
      })
      .filter((p: any) => p.similarity_score > 0)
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

