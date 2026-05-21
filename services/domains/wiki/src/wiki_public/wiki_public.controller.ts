import { Controller, Get, Param, Query } from '@nestjs/common';
import { serializeBigInt } from '../common/bigint-serializer';
import { PrismaService } from '../prisma.service';

type EntityType = 'COLLECTION' | 'ITEM' | 'ITEM_VERSION' | 'COLLECTION_TAG' | 'COLLECTION_TYPE' | 'PUBLISHER';

const NORMALIZE: Record<string, EntityType> = {
  collection: 'COLLECTION',
  COLLECTION: 'COLLECTION',
  item: 'ITEM',
  ITEM: 'ITEM',
  itemVersion: 'ITEM_VERSION',
  item_version: 'ITEM_VERSION',
  ITEM_VERSION: 'ITEM_VERSION',
  collectionTag: 'COLLECTION_TAG',
  COLLECTION_TAG: 'COLLECTION_TAG',
  tag: 'COLLECTION_TAG',
  collectionType: 'COLLECTION_TYPE',
  COLLECTION_TYPE: 'COLLECTION_TYPE',
  type: 'COLLECTION_TYPE',
  publisher: 'PUBLISHER',
  PUBLISHER: 'PUBLISHER',
};

const AUDITABLE_TYPES: EntityType[] = ['COLLECTION', 'ITEM', 'ITEM_VERSION'];

/**
 * Wiki — encyclopedic, public-facing read-only API.
 *
 * Source of truth: TemplateChangeAudit (one tenured table) for events, plus
 * live snapshots of Collection / Item / ItemVersion / CollectionTag /
 * CollectionType / Publisher for header data and cross-links.
 *
 * Filter on timeline: Status IN ('APPROVED','AUTO') so users only see approved
 * or system-emitted facts.
 *
 * Returns a uniform shape regardless of entity type so the mobile encyclopedia
 * template can render any subject with the same components.
 */
@Controller('wiki')
export class WikiPublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':entityType/:entityId')
  async getEntityWiki(
    @Param('entityType') rawType: string,
    @Param('entityId') entityId: string,
    @Query('limit') limitRaw?: string,
  ) {
    const entityType = NORMALIZE[rawType];
    if (!entityType) {
      return { error: 'invalid entityType', expected: Object.keys(NORMALIZE) };
    }
    const limit = Math.min(Math.max(Number(limitRaw) || 200, 1), 500);

    const { header, related } = await this.fetchHeaderAndRelated(entityType, entityId);
    if (!header) return { error: 'entity not found', entityType, entityId };

    const timeline = AUDITABLE_TYPES.includes(entityType)
      ? await this.prisma.templateChangeAudit.findMany({
          where: {
            EntityType: entityType as any,
            EntityId: entityId,
            Status: { in: ['APPROVED', 'AUTO'] as any },
          },
          orderBy: { CreatedAt: 'desc' },
          take: limit,
          select: {
            Id: true,
            Field: true,
            PreviousValue: true,
            NewValue: true,
            ActorId: true,
            ActorType: true,
            Source: true,
            TransactionId: true,
            Reason: true,
            Status: true,
            CreatedAt: true,
          },
        })
      : [];

    const narrative = buildNarrative(entityType, header, related, timeline);

    return serializeBigInt({ entityType, entityId, header, narrative, related, timeline });
  }

  private async fetchHeaderAndRelated(entityType: EntityType, entityId: string): Promise<{
    header: any;
    related: Record<string, any>;
  }> {
    if (entityType === 'COLLECTION') return this.fetchCollection(entityId);
    if (entityType === 'ITEM') return this.fetchItem(entityId);
    if (entityType === 'ITEM_VERSION') return this.fetchItemVersion(entityId);
    if (entityType === 'COLLECTION_TAG') return this.fetchCollectionTag(entityId);
    if (entityType === 'COLLECTION_TYPE') return this.fetchCollectionType(entityId);
    return this.fetchPublisher(entityId);
  }

  private async fetchCollection(id: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id },
      select: COLLECTION_HEADER_SELECT,
    });
    if (!collection) return { header: null, related: {} };

    const [topCollectionsInTag, topCollectionsInType, latestItems] = await Promise.all([
      collection.collectionTagId
        ? this.prisma.collection.findMany({
            where: { collectionTagId: collection.collectionTagId, NOT: { id: collection.id } },
            select: SIBLING_COLLECTION_SELECT,
            orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
            take: 8,
          })
        : Promise.resolve([]),
      collection.collectionTypeId
        ? this.prisma.collection.findMany({
            where: { collectionTypeId: collection.collectionTypeId, NOT: { id: collection.id } },
            select: SIBLING_COLLECTION_SELECT,
            orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
            take: 8,
          })
        : Promise.resolve([]),
      this.prisma.item.findMany({
        where: { collectionId: collection.id },
        select: SIBLING_ITEM_SELECT,
        orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
        take: 12,
      }),
    ]);

    return {
      header: collection,
      related: {
        publisher: collection.publisher || null,
        collectionTag: collection.collectionTag || null,
        collectionType: collection.collectionType || null,
        topCollectionsInTag,
        topCollectionsInType,
        items: latestItems,
      },
    };
  }

  private async fetchItem(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      select: ITEM_HEADER_SELECT,
    });
    if (!item) return { header: null, related: {} };

    const [versions, siblingItems] = await Promise.all([
      this.prisma.itemVersion.findMany({
        where: { itemId: item.id },
        select: SIBLING_ITEM_VERSION_SELECT,
        orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
        take: 12,
      }),
      item.collectionId
        ? this.prisma.item.findMany({
            where: { collectionId: item.collectionId, NOT: { id: item.id } },
            select: SIBLING_ITEM_SELECT,
            orderBy: [{ totalOwners: 'desc' }],
            take: 8,
          })
        : Promise.resolve([]),
    ]);

    return {
      header: item,
      related: {
        collection: item.collection || null,
        publisher: item.collection?.publisher || null,
        collectionTag: item.collection?.collectionTag || null,
        collectionType: item.collection?.collectionType || null,
        versions,
        siblingItems,
      },
    };
  }

  private async fetchItemVersion(id: string) {
    const itemVersion = await this.prisma.itemVersion.findUnique({
      where: { id },
      select: ITEM_VERSION_HEADER_SELECT,
    });
    if (!itemVersion) return { header: null, related: {} };

    const siblingVersions = itemVersion.itemId
      ? await this.prisma.itemVersion.findMany({
          where: { itemId: itemVersion.itemId, NOT: { id: itemVersion.id } },
          select: SIBLING_ITEM_VERSION_SELECT,
          orderBy: [{ totalOwners: 'desc' }],
          take: 8,
        })
      : [];

    return {
      header: itemVersion,
      related: {
        item: itemVersion.item || null,
        collection: itemVersion.item?.collection || null,
        publisher: itemVersion.item?.collection?.publisher || null,
        collectionTag: itemVersion.item?.collection?.collectionTag || null,
        collectionType: itemVersion.item?.collection?.collectionType || null,
        siblingVersions,
      },
    };
  }

  private async fetchCollectionTag(id: string) {
    const tag = await this.prisma.collectionTag.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        rarity: true,
        rarityScore: true,
        totalCollections: true,
        totalFollowers: true,
        popularityScore: true,
        createdAt: true,
        collectionType: { select: SIBLING_COLLECTION_TYPE_SELECT },
        parentTag: { select: { id: true, name: true, slug: true, imageUrl: true } },
      },
    });
    if (!tag) return { header: null, related: {} };

    const [collections, childTags] = await Promise.all([
      this.prisma.collection.findMany({
        where: { collectionTagId: tag.id },
        select: SIBLING_COLLECTION_SELECT,
        orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
        take: 24,
      }),
      this.prisma.collectionTag.findMany({
        where: { parentTagId: tag.id },
        select: { id: true, name: true, slug: true, imageUrl: true, totalCollections: true },
        orderBy: [{ popularityScore: 'desc' }],
        take: 12,
      }),
    ]);

    return {
      header: tag,
      related: {
        collectionType: tag.collectionType || null,
        parentTag: tag.parentTag || null,
        collections,
        childTags,
      },
    };
  }

  private async fetchCollectionType(id: string) {
    const type = await this.prisma.collectionType.findUnique({
      where: { id },
      select: SIBLING_COLLECTION_TYPE_SELECT,
    });
    if (!type) return { header: null, related: {} };

    const [collections, tags] = await Promise.all([
      this.prisma.collection.findMany({
        where: { collectionTypeId: type.id },
        select: SIBLING_COLLECTION_SELECT,
        orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
        take: 24,
      }),
      this.prisma.collectionTag.findMany({
        where: { collectionTypeId: type.id },
        select: { id: true, name: true, slug: true, imageUrl: true, totalCollections: true },
        orderBy: [{ popularityScore: 'desc' }],
        take: 24,
      }),
    ]);

    return { header: type, related: { collections, tags } };
  }

  private async fetchPublisher(id: string) {
    const publisher = await this.prisma.publisher.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        legalName: true,
        slug: true,
        description: true,
        logoUrl: true,
        websiteUrl: true,
        countryCode: true,
        foundedYear: true,
        totalCollections: true,
        totalItems: true,
        verifiedStatus: true,
        createdAt: true,
      },
    });
    if (!publisher) return { header: null, related: {} };

    const collections = await this.prisma.collection.findMany({
      where: { publisherId: publisher.id },
      select: SIBLING_COLLECTION_SELECT,
      orderBy: [{ totalOwners: 'desc' }, { createdAt: 'desc' }],
      take: 24,
    });

    return { header: publisher, related: { collections } };
  }
}

// =====================================================================
// Reusable Prisma selects — keep payloads predictable & cacheable.
// =====================================================================

const SIBLING_COLLECTION_TYPE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  iconUrl: true,
  metadataType: true,
  totalCollections: true,
  totalItems: true,
  popularityScore: true,
  createdAt: true,
} as const;

const SIBLING_COLLECTION_TAG_SELECT = {
  id: true,
  name: true,
  slug: true,
  imageUrl: true,
  rarity: true,
  totalCollections: true,
} as const;

const SIBLING_PUBLISHER_SELECT = {
  id: true,
  name: true,
  slug: true,
  logoUrl: true,
  countryCode: true,
  verifiedStatus: true,
} as const;

const SIBLING_COLLECTION_SELECT = {
  id: true,
  name: true,
  slug: true,
  imageUrl: true,
  thumbnailUrl: true,
  rarity: true,
  totalOwners: true,
  totalItemsCount: true,
  marketPriceAvg: true,
  marketPriceCurrency: true,
} as const;

const SIBLING_ITEM_SELECT = {
  id: true,
  name: true,
  slug: true,
  imageUrl: true,
  rarity: true,
  totalOwners: true,
  marketPriceAvg: true,
  marketPriceCurrency: true,
} as const;

const SIBLING_ITEM_VERSION_SELECT = {
  id: true,
  versionName: true,
  versionCode: true,
  slug: true,
  imageUrl: true,
  rarity: true,
  totalOwners: true,
  marketPriceAvg: true,
  marketPriceCurrency: true,
} as const;

const COLLECTION_HEADER_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  thumbnailUrl: true,
  year: true,
  rarity: true,
  totalItemsCount: true,
  totalOwners: true,
  marketPriceMin: true,
  marketPriceMax: true,
  marketPriceAvg: true,
  marketPriceMedian: true,
  marketPriceCurrency: true,
  marketPriceCount: true,
  totalTransactionsCount: true,
  totalVolumeTraded: true,
  firstTransactionAt: true,
  lastTransactionAt: true,
  lastTransactionPrice: true,
  lastTransactionCurrency: true,
  createdAt: true,
  collectionTypeId: true,
  collectionTagId: true,
  publisherId: true,
  publisher: { select: SIBLING_PUBLISHER_SELECT },
  collectionTag: { select: SIBLING_COLLECTION_TAG_SELECT },
  collectionType: { select: SIBLING_COLLECTION_TYPE_SELECT },
} as const;

const ITEM_HEADER_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  year: true,
  rarity: true,
  totalOwners: true,
  marketPriceMin: true,
  marketPriceMax: true,
  marketPriceAvg: true,
  marketPriceMedian: true,
  marketPriceCurrency: true,
  marketPriceCount: true,
  totalTransactionsCount: true,
  totalVolumeTraded: true,
  firstTransactionAt: true,
  lastTransactionAt: true,
  lastTransactionPrice: true,
  lastTransactionCurrency: true,
  createdAt: true,
  collectionId: true,
  collection: {
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      publisher: { select: SIBLING_PUBLISHER_SELECT },
      collectionTag: { select: SIBLING_COLLECTION_TAG_SELECT },
      collectionType: { select: SIBLING_COLLECTION_TYPE_SELECT },
    },
  },
} as const;

const ITEM_VERSION_HEADER_SELECT = {
  id: true,
  versionName: true,
  versionCode: true,
  slug: true,
  description: true,
  imageUrl: true,
  year: true,
  rarity: true,
  totalOwners: true,
  marketPriceMin: true,
  marketPriceMax: true,
  marketPriceAvg: true,
  marketPriceMedian: true,
  marketPriceCurrency: true,
  marketPriceCount: true,
  totalTransactionsCount: true,
  totalVolumeTraded: true,
  firstTransactionAt: true,
  lastTransactionAt: true,
  lastTransactionPrice: true,
  lastTransactionCurrency: true,
  createdAt: true,
  itemId: true,
  item: {
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      collectionId: true,
      collection: {
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          publisher: { select: SIBLING_PUBLISHER_SELECT },
          collectionTag: { select: SIBLING_COLLECTION_TAG_SELECT },
          collectionType: { select: SIBLING_COLLECTION_TYPE_SELECT },
        },
      },
    },
  },
} as const;

// =====================================================================
// Narrative builder — generates an encyclopedic prose fallback.
// =====================================================================

function buildNarrative(
  entityType: EntityType,
  header: any,
  related: Record<string, any>,
  events: Array<{ Field: string; CreatedAt: Date }>,
): string[] {
  const lines: string[] = [];
  const name = header?.name || header?.versionName || header?.legalName || 'Este elemento';
  const created = header?.createdAt ? new Date(header.createdAt) : null;

  if (entityType === 'PUBLISHER') {
    const founded = header?.foundedYear ? ` (fundada en ${header.foundedYear})` : '';
    lines.push(`${name}${founded} es una editorial registrada en Collexionis.`);
    if (header?.totalCollections) {
      lines.push(`Mantiene ${header.totalCollections} colecciones publicadas y ${header.totalItems || 0} items en su catálogo.`);
    }
    if (related?.collections?.length) {
      lines.push(`Sus colecciones más coleccionadas incluyen: ${(related.collections as any[]).slice(0, 5).map((c) => c.name).join(', ')}.`);
    }
    return lines;
  }

  if (entityType === 'COLLECTION_TYPE') {
    lines.push(`${name} es un tipo de colección dentro del ecosistema Collexionis.`);
    if (header?.totalCollections) {
      lines.push(`Existen ${header.totalCollections} colecciones registradas bajo este tipo y ${header.totalItems || 0} items totales.`);
    }
    if (related?.tags?.length) {
      lines.push(`Tags asociados destacados: ${(related.tags as any[]).slice(0, 6).map((t) => t.name).join(', ')}.`);
    }
    return lines;
  }

  if (entityType === 'COLLECTION_TAG') {
    lines.push(`${name} es un tag temático que agrupa colecciones afines en Collexionis.`);
    if (header?.totalCollections) {
      lines.push(`Reúne ${header.totalCollections} colecciones y cuenta con ${header.totalFollowers || 0} seguidores.`);
    }
    if (related?.collections?.length) {
      lines.push(`Las colecciones más coleccionadas bajo este tag son: ${(related.collections as any[]).slice(0, 5).map((c) => c.name).join(', ')}.`);
    }
    return lines;
  }

  if (created) {
    lines.push(`${name} fue registrado en el catálogo el ${formatDate(created)}.`);
  }
  const ctxBits: string[] = [];
  if (related?.publisher?.name) ctxBits.push(`editorial ${related.publisher.name}`);
  if (related?.collectionType?.name) ctxBits.push(`tipo ${related.collectionType.name}`);
  if (related?.collectionTag?.name) ctxBits.push(`tag ${related.collectionTag.name}`);
  if (ctxBits.length) lines.push(`Pertenece a ${ctxBits.join(', ')}.`);

  if (header?.totalTransactionsCount > 0) {
    const cur = header.marketPriceCurrency || header.lastTransactionCurrency || '';
    lines.push(
      `Se han cerrado ${header.totalTransactionsCount} transacciones registradas, moviendo un volumen total de ${fmtMoney(header.totalVolumeTraded, cur)}.`,
    );
    if (header.marketPriceMin && header.marketPriceMax) {
      lines.push(
        `Precio mínimo histórico: ${fmtMoney(header.marketPriceMin, cur)}. Precio máximo: ${fmtMoney(header.marketPriceMax, cur)}. Promedio: ${fmtMoney(header.marketPriceAvg, cur)}.`,
      );
    }
    if (header.lastTransactionAt) {
      lines.push(
        `Última transacción: ${fmtMoney(header.lastTransactionPrice, header.lastTransactionCurrency || cur)} el ${formatDate(new Date(header.lastTransactionAt))}.`,
      );
    }
  } else {
    lines.push('No hay transacciones cerradas registradas para este elemento todavía.');
  }
  if (header?.totalOwners > 0) {
    lines.push(`Coleccionistas con copias en su inventario: ${header.totalOwners}.`);
  }
  if (events.length > 0) {
    lines.push(`Se han registrado ${events.length} eventos en su historia pública.`);
  }
  return lines;
}

function fmtMoney(value: any, currency: string | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const cur = currency || '';
  return `${n.toFixed(2)} ${cur}`.trim();
}

function formatDate(d: Date): string {
  try {
    return d.toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
