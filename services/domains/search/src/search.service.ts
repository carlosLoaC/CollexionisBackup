import { Injectable } from '@nestjs/common';
import { OrganizationType } from '@collexionis/lib/prisma-client';
import { PrismaService } from './prisma.service';

type SearchResultType =
  | 'collection'
  | 'item'
  | 'itemVersion'
  | 'profile'
  | 'collectionTag'
  | 'organization'
  | 'clan';

type CollectionSearchData = {
  type: 'collection';
  itemsCount: number;
  year: number | null;
  publisherName: string | null;
  collectionTagName: string | null;
};

type ItemSearchData = {
  type: 'item';
  number: string | null;
  collectionId: string;
  collectionName: string;
  publisherName: string | null;
  year: number | null;
};

type ItemVersionSearchData = {
  type: 'itemVersion';
  itemId: string;
  itemName: string;
  collectionName: string;
  versionCode: string | null;
  estimatedValue: number | null;
  currency: string;
};

type ProfileSearchData = {
  type: 'profile';
  username: string | null;
  city: string | null;
  countryCode: string | null;
};

type CollectionTagSearchData = {
  type: 'collectionTag';
  slug: string;
  totalCollections: number;
  relatedCollections: Array<{
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
  }>;
};

type OrganizationSearchData = {
  type: 'organization';
  source: 'organization' | 'publisher';
  organizationType: OrganizationType | null;
  status: string | null;
  website: string | null;
  organizationId: string | null;
  totalCollections: number | null;
  totalItems: number | null;
  verified: boolean | null;
};

type ClanSearchData = {
  type: 'clan';
  organizationType: OrganizationType | null;
  status: string | null;
  memberCount: number | null;
  visibility: string | null;
};

type SearchResultData =
  | CollectionSearchData
  | ItemSearchData
  | ItemVersionSearchData
  | ProfileSearchData
  | CollectionTagSearchData
  | OrganizationSearchData
  | ClanSearchData;

interface SearchResult {
  type: SearchResultType;
  id: string;
  name: string;
  imageUrl?: string;
  description?: string;
  context?: string;
  score: number;
  data?: SearchResultData;
}

interface SearchPage {
  results: SearchResult[];
  total: number;
  hasMore: boolean;
}

const DEFAULT_TYPE_ORDER: Record<SearchResultType, number> = {
  collection: 1,
  collectionTag: 2,
  item: 3,
  itemVersion: 3,
  profile: 4,
  clan: 5,
  organization: 6,
};

/**
 * Per-context type ordering: adjusts result relevance based on the tab/panel
 * the user was in when they opened search.
 */
const CONTEXT_TYPE_ORDER: Record<string, Record<SearchResultType, number>> = {
  MyCollections:  { collection: 1, item: 2, itemVersion: 3, collectionTag: 4, profile: 5, clan: 6, organization: 7 },
  Wishlist:       { collection: 1, item: 2, itemVersion: 3, collectionTag: 4, profile: 5, clan: 6, organization: 7 },
  MyShowcase:     { collection: 1, item: 2, itemVersion: 3, collectionTag: 4, profile: 5, clan: 6, organization: 7 },
  PublicShowcase: { collection: 1, collectionTag: 2, item: 3, itemVersion: 4, profile: 5, clan: 6, organization: 7 },
  MyItems:        { item: 1, itemVersion: 2, collection: 3, collectionTag: 4, profile: 5, clan: 6, organization: 7 },
  Wiki:           { collection: 1, collectionTag: 2, item: 3, itemVersion: 4, profile: 5, clan: 6, organization: 7 },
  Suggest:        { collection: 1, item: 2, itemVersion: 3, collectionTag: 4, profile: 5, clan: 6, organization: 7 },
  Votations:      { collection: 1, collectionTag: 2, item: 3, itemVersion: 4, profile: 5, clan: 6, organization: 7 },
  Clans:          { clan: 1, profile: 2, organization: 3, collection: 4, collectionTag: 5, item: 6, itemVersion: 7 },
  Profile:        { profile: 1, clan: 2, organization: 3, collection: 4, collectionTag: 5, item: 6, itemVersion: 7 },
  Dashboard:      { collection: 1, item: 2, organization: 3, profile: 4, clan: 5, collectionTag: 6, itemVersion: 7 },
  Transactions:   { item: 1, itemVersion: 2, collection: 3, profile: 4, organization: 5, collectionTag: 6, clan: 7 },
  Offers:         { item: 1, itemVersion: 2, collection: 3, profile: 4, organization: 5, collectionTag: 6, clan: 7 },
};

@Injectable()
export class SearchService {
  constructor(private prisma: PrismaService) {}

  /**
   * Global search across searchable entities.
   */
  async globalSearch(query: string, limit = 50, context?: string, offset = 0): Promise<SearchPage> {
    const qRaw = String(query || '').trim();
    // SECURITY: Enforce upper bound to prevent DoS via expensive ILIKE on unbounded input
    if (qRaw.length < 2 || qRaw.length > 200) {
      return {
        results: [],
        total: 0,
        hasMore: false,
      };
    }

    const maxLimit = Math.max(1, Math.min(100, Number(limit) || 50));
    const safeOffset = Math.max(0, Number(offset) || 0);
    const perEntityTake = Math.max(24, Math.min(240, safeOffset + maxLimit + 24));
    const q = qRaw.toLowerCase();

    const settled = await Promise.allSettled([
      this.searchCollections(q, perEntityTake),
      this.searchItems(q, perEntityTake),
      this.searchItemVersions(q, perEntityTake),
      this.searchProfiles(q, perEntityTake),
      this.searchCollectionTags(q, perEntityTake),
      this.searchOrganizations(q, perEntityTake),
      this.searchPublishersAsOrganizations(q, perEntityTake),
      this.searchClans(q, perEntityTake),
    ]);

    const merged: SearchResult[] = [];
    for (const block of settled) {
      if (block.status === 'fulfilled') {
        merged.push(...block.value);
      }
    }

    const dedup = new Map<string, SearchResult>();
    merged.forEach((entry) => {
      const key = `${entry.type}:${entry.id}`;
      const existing = dedup.get(key);
      if (!existing || entry.score > existing.score) {
        dedup.set(key, entry);
      }
    });

    const typeOrder = (context && CONTEXT_TYPE_ORDER[context]) || DEFAULT_TYPE_ORDER;
    const results = Array.from(dedup.values());
    results.sort((a, b) => {
      const priorityDiff =
        (typeOrder[a.type] || Number.MAX_SAFE_INTEGER) -
        (typeOrder[b.type] || Number.MAX_SAFE_INTEGER);
      if (priorityDiff !== 0) return priorityDiff;
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });

    const total = results.length;
    const paged = results.slice(safeOffset, safeOffset + maxLimit);

    return {
      results: paged,
      total,
      hasMore: safeOffset + paged.length < total,
    };
  }

  private async searchCollections(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.collection.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
          { publisher: { name: { contains: q, mode: 'insensitive' } } },
          { collectionTag: { name: { contains: q, mode: 'insensitive' } } },
        ],
      },
      include: {
        publisher: { select: { name: true } },
        collectionTag: { select: { name: true } },
        _count: { select: { items: true } },
      },
      take,
    });

    return rows.map((c) => {
      const publisherName = c.publisher?.name || '';
      const tagName = c.collectionTag?.name || '';
      const contextParts = [publisherName, c.year ? String(c.year) : ''].filter(Boolean);

      return {
        type: 'collection' as const,
        id: c.id,
        name: c.name,
        imageUrl: c.imageUrl || undefined,
        description: c.description || undefined,
        context: contextParts.join(' · ') || 'Coleccion',
        score: this.calculateScore(q, c.name, c.description, c.slug, publisherName, tagName),
        data: {
          type: 'collection',
          itemsCount: c._count?.items || 0,
          year: c.year || null,
          publisherName: publisherName || null,
          collectionTagName: tagName || null,
        },
      };
    });
  }

  private async searchItems(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.item.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { number: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
          { collection: { name: { contains: q, mode: 'insensitive' } } },
        ],
      },
      include: {
        collection: {
          select: {
            id: true,
            name: true,
            year: true,
            publisher: { select: { name: true } },
          },
        },
      },
      take,
    });

    return rows.map((i) => {
      const collectionName = i.collection?.name || 'Sin coleccion';
      const publisherName = i.collection?.publisher?.name || '';
      const contextParts = [collectionName, publisherName].filter(Boolean);

      return {
        type: 'item' as const,
        id: i.id,
        name: i.name || `Item #${i.number}`,
        imageUrl: i.imageUrl || undefined,
        description: i.description || undefined,
        context: contextParts.join(' · '),
        score: this.calculateScore(q, i.name, i.description, i.number, collectionName, publisherName),
        data: {
          type: 'item',
          number: i.number || null,
          collectionId: i.collectionId,
          collectionName,
          publisherName: publisherName || null,
          year: i.collection?.year || null,
        },
      };
    });
  }

  private async searchItemVersions(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.itemVersion.findMany({
      where: {
        OR: [
          { versionName: { contains: q, mode: 'insensitive' } },
          { versionCode: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { item: { name: { contains: q, mode: 'insensitive' } } },
          { item: { collection: { name: { contains: q, mode: 'insensitive' } } } },
        ],
      },
      include: {
        item: {
          select: {
            id: true,
            name: true,
            collection: { select: { name: true } },
          },
        },
      },
      take,
    });

    return rows.map((v) => {
      const collectionName = v.item?.collection?.name || 'Sin coleccion';
      const itemName = v.item?.name || 'Sin item';

      return {
        type: 'itemVersion' as const,
        id: v.id,
        name: v.versionName || `Version ${v.id.slice(0, 8)}`,
        imageUrl: v.imageUrl || undefined,
        description: v.description || undefined,
        context: `${collectionName} > ${itemName}`,
        score: this.calculateScore(q, v.versionName, v.versionCode, v.description, itemName, collectionName),
        data: {
          type: 'itemVersion',
          itemId: v.itemId,
          itemName,
          collectionName,
          versionCode: v.versionCode,
          estimatedValue: v.estimatedValue ? Number(v.estimatedValue) : null,
          currency: v.currency || 'USD',
        },
      };
    });
  }

  private async searchProfiles(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.profile.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { displayName: { contains: q, mode: 'insensitive' } },
          { bio: { contains: q, mode: 'insensitive' } },
          { city: { contains: q, mode: 'insensitive' } },
        ],
      },
      take,
    });

    return rows.map((p) => ({
      type: 'profile' as const,
      id: p.id,
      name: p.displayName || p.username || 'Usuario',
      imageUrl: p.avatarUrl || undefined,
      description: p.bio || undefined,
      context: p.username ? `@${p.username}` : 'Perfil',
      score: this.calculateScore(q, p.username, p.displayName, p.bio, p.city),
      data: {
        type: 'profile',
        username: p.username || null,
        city: p.city || null,
        countryCode: p.countryCode || null,
      },
    }));
  }

  private async searchCollectionTags(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.collectionTag.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
        ],
      },
      take,
    });

    const tagIds = rows.map((tag) => tag.id);
    const relatedCollectionsByTag = new Map<
      string,
      Array<{ id: string; name: string; slug: string; imageUrl: string | null }>
    >();

    if (tagIds.length > 0) {
      const relatedCollections = await this.prisma.collection.findMany({
        where: {
          collectionTagId: { in: tagIds },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          collectionTagId: true,
        },
        orderBy: {
          name: 'asc',
        },
        take: Math.max(120, take * 3),
      });

      for (const collection of relatedCollections) {
        const tagId = collection.collectionTagId;
        if (!tagId) continue;
        const current = relatedCollectionsByTag.get(tagId) || [];
        if (current.length >= 3) continue;
        current.push({
          id: collection.id,
          name: collection.name,
          slug: collection.slug,
          imageUrl: collection.imageUrl,
        });
        relatedCollectionsByTag.set(tagId, current);
      }
    }

    return rows.map((t) => ({
      type: 'collectionTag' as const,
      id: t.id,
      name: t.name,
      imageUrl: t.imageUrl || undefined,
      description: t.description || undefined,
      context: 'Etiqueta',
      score: this.calculateScore(q, t.name, t.description, t.slug),
      data: {
        type: 'collectionTag',
        slug: t.slug,
        totalCollections: t.totalCollections || 0,
        relatedCollections: relatedCollectionsByTag.get(t.id) || [],
      },
    }));
  }

  private async searchOrganizations(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.organization.findMany({
      where: {
        organizationType: { notIn: [OrganizationType.COLLECTIVE, OrganizationType.DAO] },
        OR: [
          { publicName: { contains: q, mode: 'insensitive' } },
          { legalName: { contains: q, mode: 'insensitive' } },
          { website: { contains: q, mode: 'insensitive' } },
          { profile: { description: { contains: q, mode: 'insensitive' } } },
        ],
      },
      include: {
        profile: { select: { description: true } },
      },
      take,
    });

    const organizationIds = rows.map((o) => o.id);
    const publishersByOrganizationId = new Map<string, { totalCollections: number | null; totalItems: number | null; verified: boolean | null }>();

    if (organizationIds.length > 0) {
      const linkedPublishers = await this.prisma.publisher.findMany({
        where: {
          organizationId: { in: organizationIds },
        },
        select: {
          organizationId: true,
          totalCollections: true,
          totalItems: true,
          verifiedStatus: true,
        },
      });

      linkedPublishers.forEach((publisher) => {
        if (!publisher.organizationId || publishersByOrganizationId.has(publisher.organizationId)) return;
        publishersByOrganizationId.set(publisher.organizationId, {
          totalCollections: publisher.totalCollections,
          totalItems: publisher.totalItems,
          verified: publisher.verifiedStatus,
        });
      });
    }

    return rows.map((o) => ({
      type: 'organization' as const,
      id: o.id,
      name: o.publicName || o.legalName || 'Organizacion',
      imageUrl: o.logoUrl || undefined,
      description: o.profile?.description || undefined,
      context: 'Organizacion',
      score: this.calculateScore(q, o.publicName, o.legalName, o.profile?.description, o.website),
      data: {
        type: 'organization',
        source: 'organization',
        organizationType: o.organizationType || null,
        status: o.status || null,
        website: o.website || null,
        organizationId: o.id,
        totalCollections: publishersByOrganizationId.get(o.id)?.totalCollections ?? null,
        totalItems: publishersByOrganizationId.get(o.id)?.totalItems ?? null,
        verified: publishersByOrganizationId.get(o.id)?.verified ?? null,
      },
    }));
  }

  private async searchClans(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.organization.findMany({
      where: {
        organizationType: { in: [OrganizationType.COLLECTIVE, OrganizationType.DAO] },
        OR: [
          { publicName: { contains: q, mode: 'insensitive' } },
          { legalName: { contains: q, mode: 'insensitive' } },
          { profile: { description: { contains: q, mode: 'insensitive' } } },
        ],
      },
      include: {
        profile: { select: { description: true } },
      },
      take,
    });

    return rows.map((o) => ({
      type: 'clan' as const,
      id: o.id,
      name: o.publicName || o.legalName || 'Clan',
      imageUrl: o.logoUrl || undefined,
      description: o.profile?.description || undefined,
      context: 'Clan',
      score: this.calculateScore(q, o.publicName, o.legalName, o.profile?.description),
      data: {
        type: 'clan',
        organizationType: o.organizationType || null,
        status: o.status || null,
        memberCount: null,
        visibility: null,
      },
    }));
  }

  private async searchPublishersAsOrganizations(q: string, take: number): Promise<SearchResult[]> {
    const rows = await this.prisma.publisher.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { legalName: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
        ],
      },
      take,
    });

    return rows.map((p) => ({
      type: 'organization' as const,
      id: p.id,
      name: p.name,
      imageUrl: p.logoUrl || undefined,
      description: p.description || undefined,
      context: 'Editorial',
      score: this.calculateScore(q, p.name, p.legalName, p.description, p.slug),
      data: {
        type: 'organization',
        source: 'publisher',
        organizationType: null,
        status: null,
        website: null,
        organizationId: p.organizationId,
        totalCollections: p.totalCollections,
        totalItems: p.totalItems,
        verified: p.verifiedStatus,
      },
    }));
  }

  /**
   * Match score with small normalization for diacritics and token overlap.
   */
  private calculateScore(query: string, ...texts: (string | null | undefined)[]): number {
    let maxScore = 0;
    const q = this.normalizeText(query.toLowerCase());

    for (const text of texts) {
      if (!text) continue;
      const t = this.normalizeText(String(text).toLowerCase());

      if (t === q) {
        maxScore = Math.max(maxScore, 1.0);
      } else if (t.startsWith(q)) {
        maxScore = Math.max(maxScore, 0.96);
      } else if (t.includes(q)) {
        maxScore = Math.max(maxScore, 0.82);
      } else {
        const words = t.split(/\s+/).filter(Boolean);
        const queryWords = q.split(/\s+/).filter(Boolean);
        if (!queryWords.length) continue;
        const matchedWords = queryWords.filter((w) => words.some((wt) => wt.includes(w)));
        const ratio = matchedWords.length / queryWords.length;
        if (ratio > 0) {
          maxScore = Math.max(maxScore, 0.56 * ratio);
        }
      }
    }

    return maxScore;
  }

  private normalizeText(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
}
