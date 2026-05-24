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
        orderBy: [{ slug: 'asc' }, { name: 'asc' }],
        take: 500,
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
            orderBy: [{ slug: 'asc' }, { name: 'asc' }],
            take: 500,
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
  totalItems: true,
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
  totalItems: true,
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
// Narrative builder — long-form encyclopedic prose (Wikipedia-style).
//
// Design principles:
//  - Every available metadata field becomes part of the prose. We do not
//    drop facts; if a field is missing we explicitly say "desconocido/-a"
//    and integrate it into the sentence so the article remains coherent.
//  - The opening paragraph compresses identity, classification and origin
//    into a single dense sentence (Wikipedia lede).
//  - Subsequent paragraphs expand: market history, presence in the
//    catalog, genealogy/relationships, relevance.
//  - Outputs an array of strings — each string is a paragraph.
// =====================================================================

const UNK = 'desconocido';
const UNK_F = 'desconocida';

function fmtCount(value: any, fallback: string = UNK): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n.toLocaleString('es-CO');
}

function joinList(parts: Array<string | null | undefined>, sep = ', '): string {
  return parts.filter((p): p is string => Boolean(p && String(p).trim().length)).join(sep);
}

function buildNarrative(
  entityType: EntityType,
  header: any,
  related: Record<string, any>,
  events: Array<{ Field: string; CreatedAt: Date }>,
): string[] {
  const paragraphs: string[] = [];
  const name = header?.name || header?.versionName || header?.legalName || 'Este elemento';

  // ─────────────────────────────────────────────────────────────────────
  // PUBLISHER
  // ─────────────────────────────────────────────────────────────────────
  if (entityType === 'PUBLISHER') {
    // Lede
    const legal = header?.legalName && header.legalName !== header?.name ? ` (razón social ${header.legalName})` : '';
    const founded = header?.foundedYear ? `, fundada en ${header.foundedYear}` : ', con año de fundación desconocido';
    const country = header?.countryCode ? ` y con sede registrada en ${header.countryCode}` : ' y país de sede sin registrar';
    const verified = header?.verifiedStatus
      ? ` Su estado de verificación dentro de Collexionis es "${header.verifiedStatus}".`
      : ' Su estado de verificación dentro de Collexionis aún no ha sido confirmado.';
    paragraphs.push(
      `${name}${legal} es una editorial registrada en el catálogo público de Collexionis${founded}${country}.${verified}`,
    );

    // Description / context
    if (header?.description) {
      paragraphs.push(header.description);
    } else {
      paragraphs.push(
        `Aún no existe una descripción editorial publicada para ${name}; los coleccionistas registrados en la plataforma pueden contribuir a redactarla mediante la sección de sugerencias.`,
      );
    }

    // Web presence
    if (header?.websiteUrl) {
      paragraphs.push(`Su presencia oficial en línea se encuentra en ${header.websiteUrl}, sitio al que pueden remitirse coleccionistas y nuevos socios para consultar información comercial y catálogo extendido.`);
    } else {
      paragraphs.push(`No se ha registrado un sitio web oficial para esta editorial dentro de la plataforma; cualquier coleccionista que conozca esta información puede aportarla a través de la sección de sugerencias.`);
    }

    // Catalog footprint
    paragraphs.push(
      `Hasta la fecha, ${name} mantiene en su catálogo público ${fmtCount(header?.totalCollections)} colecciones publicadas y ${fmtCount(header?.totalItems)} items distintos catalogados, lo que la posiciona dentro del ecosistema editorial registrado por Collexionis.`,
    );

    // Notable collections
    if (related?.collections?.length) {
      const top = (related.collections as any[]).slice(0, 8).map((c) => c.name).filter(Boolean);
      if (top.length) {
        paragraphs.push(`Entre sus colecciones registradas en la plataforma se encuentran, por número de coleccionistas activos: ${top.join(', ')}.`);
      }
    } else {
      paragraphs.push(`No hay colecciones publicadas asociadas a esta editorial en el catálogo todavía.`);
    }

    // Registration timestamp (closing)
    paragraphs.push(
      `La ficha de esta editorial fue registrada en Collexionis el ${header?.createdAt ? formatDate(new Date(header.createdAt)) : 'una fecha desconocida'}, y desde entonces es mantenida por la comunidad editorial bajo el modelo público y auditable de la plataforma.`,
    );
    return paragraphs;
  }

  // ─────────────────────────────────────────────────────────────────────
  // COLLECTION_TYPE
  // ─────────────────────────────────────────────────────────────────────
  if (entityType === 'COLLECTION_TYPE') {
    paragraphs.push(
      `${name} es una clasificación tipológica empleada por Collexionis para agrupar colecciones que comparten una misma naturaleza, formato o propósito coleccionable.`,
    );

    if (header?.description) {
      paragraphs.push(header.description);
    } else {
      paragraphs.push(
        `Actualmente no existe una descripción extendida publicada para esta tipología; sin embargo, su utilidad se manifiesta en cómo organiza el catálogo público de la plataforma.`,
      );
    }

    if (header?.metadataType) {
      paragraphs.push(
        `Las colecciones inscritas bajo esta tipología comparten el esquema de metadatos "${header.metadataType}", el cual define los campos estructurales que cada elemento debe diligenciar para ser comparable con sus pares.`,
      );
    } else {
      paragraphs.push(
        `Esta tipología aún no tiene definido un esquema de metadatos específico, por lo que las colecciones que pertenecen a ella comparten únicamente los campos genéricos del catálogo.`,
      );
    }

    paragraphs.push(
      `En total se registran ${fmtCount(header?.totalCollections)} colecciones bajo esta tipología y ${fmtCount(header?.totalItems)} items atribuidos en su conjunto, con un puntaje de popularidad consolidado de ${fmtCount(header?.popularityScore)}.`,
    );

    if (related?.tags?.length) {
      const tags = (related.tags as any[]).slice(0, 10).map((t) => t.name).filter(Boolean);
      if (tags.length) paragraphs.push(`Los tags temáticos más relevantes asociados a esta tipología son: ${tags.join(', ')}.`);
    }
    if (related?.collections?.length) {
      const cols = (related.collections as any[]).slice(0, 8).map((c) => c.name).filter(Boolean);
      if (cols.length) paragraphs.push(`Algunas de las colecciones representativas registradas bajo esta tipología son: ${cols.join(', ')}.`);
    }
    paragraphs.push(
      `Esta tipología fue registrada en el catálogo el ${header?.createdAt ? formatDate(new Date(header.createdAt)) : 'una fecha desconocida'}.`,
    );
    return paragraphs;
  }

  // ─────────────────────────────────────────────────────────────────────
  // COLLECTION_TAG
  // ─────────────────────────────────────────────────────────────────────
  if (entityType === 'COLLECTION_TAG') {
    const typeBit = related?.collectionType?.name ? ` dentro de la tipología "${related.collectionType.name}"` : ' sin tipología asociada';
    const parentBit = related?.parentTag?.name ? `, descendiente del tag superior "${related.parentTag.name}"` : '';
    paragraphs.push(
      `${name} es un tag temático registrado en Collexionis${typeBit}${parentBit}, empleado para agrupar colecciones que comparten un eje conceptual común.`,
    );

    if (header?.description) {
      paragraphs.push(header.description);
    } else {
      paragraphs.push(
        `Por el momento no existe una descripción extendida publicada para este tag; los coleccionistas pueden aportar contenido enciclopédico mediante la sección de sugerencias.`,
      );
    }

    const rarity = header?.rarity ? `Su rareza catalogada es "${header.rarity}"` : 'Su rareza es desconocida';
    const rarityScore = Number(header?.rarityScore) > 0 ? `, con un puntaje numérico de rareza de ${header.rarityScore}` : '';
    paragraphs.push(`${rarity}${rarityScore}, métrica derivada del percentil de posesión entre los coleccionistas activos de la plataforma.`);

    paragraphs.push(
      `El tag agrupa actualmente ${fmtCount(header?.totalCollections)} colecciones, cuenta con ${fmtCount(header?.totalFollowers)} seguidores que lo han marcado en su perfil y mantiene un puntaje de popularidad de ${fmtCount(header?.popularityScore)}, indicador de su tracción dentro del ecosistema.`,
    );

    if (related?.collections?.length) {
      const cols = (related.collections as any[]).slice(0, 8).map((c) => c.name).filter(Boolean);
      if (cols.length) paragraphs.push(`Entre las colecciones más coleccionadas bajo este tag se cuentan: ${cols.join(', ')}.`);
    } else {
      paragraphs.push(`Aún no hay colecciones asignadas a este tag en el catálogo.`);
    }
    if (related?.childTags?.length) {
      const child = (related.childTags as any[]).slice(0, 12).map((t) => t.name).filter(Boolean);
      if (child.length) paragraphs.push(`Tags derivados que heredan de este: ${child.join(', ')}.`);
    }
    paragraphs.push(
      `Este tag fue registrado en el catálogo el ${header?.createdAt ? formatDate(new Date(header.createdAt)) : 'una fecha desconocida'}.`,
    );
    return paragraphs;
  }

  // ─────────────────────────────────────────────────────────────────────
  // COLLECTION / ITEM / ITEM_VERSION (auditable, market-rich entities)
  // ─────────────────────────────────────────────────────────────────────
  const isCollection = entityType === 'COLLECTION';
  const isItem = entityType === 'ITEM';
  const isVersion = entityType === 'ITEM_VERSION';

  // ── LEDE: identity + origin (Wikipedia-style first sentence) ─────────
  const cur = header?.marketPriceCurrency || header?.lastTransactionCurrency || '';
  if (isCollection) {
    const pubBit = related?.publisher?.name
      ? `publicada por la editorial ${related.publisher.name}`
      : 'cuyo editor responsable no ha sido registrado en la plataforma';
    const typeBit = related?.collectionType?.name
      ? ` perteneciente a la tipología "${related.collectionType.name}"`
      : '';
    const tagBit = related?.collectionTag?.name
      ? ` y agrupada bajo el tag temático "${related.collectionTag.name}"`
      : ', sin tag temático asignado';
    const yearBit = header?.year ? `, correspondiente al año ${header.year}` : ', con año de publicación desconocido';
    paragraphs.push(
      `${name} es una colección coleccionable registrada en Collexionis${typeBit}, ${pubBit}${tagBit}${yearBit}.`,
    );
  } else if (isItem) {
    const colBit = related?.collection?.name
      ? `pertenece a la colección ${related.collection.name}`
      : 'no figura aún asociado a una colección base en el catálogo';
    const pubBit = related?.publisher?.name
      ? `, publicada originalmente por la editorial ${related.publisher.name}`
      : ', cuya editorial responsable no ha sido registrada';
    const tagBit = related?.collectionTag?.name
      ? `, agrupada bajo el tag temático "${related.collectionTag.name}"`
      : '';
    const numberBit = header?.slug ? `, identificado en el catálogo con el código "${header.slug}"` : ', sin código de catálogo asignado';
    const yearBit = header?.year ? ` y correspondiente al año ${header.year}` : ', con año desconocido';
    paragraphs.push(
      `${name} es un item de catálogo${numberBit}${yearBit}; ${colBit}${pubBit}${tagBit}.`,
    );
  } else if (isVersion) {
    const itemBit = related?.item?.name ? `del item ${related.item.name}` : 'de un item base no registrado';
    const colBit = related?.collection?.name ? `, perteneciente a la colección ${related.collection.name}` : '';
    const pubBit = related?.publisher?.name ? `, publicada por la editorial ${related.publisher.name}` : '';
    const codeBit = header?.versionCode ? `, identificada con el código "${header.versionCode}"` : ', sin código de versión asignado';
    const yearBit = header?.year ? ` y correspondiente al año ${header.year}` : '';
    paragraphs.push(
      `${name} es una variante específica${codeBit}${yearBit} ${itemBit}${colBit}${pubBit}.`,
    );
  }

  // ── DESCRIPCIÓN editorial ────────────────────────────────────────────
  if (header?.description) {
    paragraphs.push(header.description);
  } else {
    paragraphs.push(
      `No existe todavía una descripción editorial extensa publicada para ${name}; los coleccionistas con conocimiento sobre este elemento pueden contribuir con texto enciclopédico mediante la sección de sugerencias.`,
    );
  }

  // ── RAREZA y posicionamiento dentro del catálogo ────────────────────
  if (header?.rarity) {
    paragraphs.push(
      `En términos de rareza, este elemento está catalogado como "${header.rarity}", una clasificación derivada del percentil de posesión que ostenta entre los coleccionistas activos de Collexionis y que lo ubica dentro de un segmento específico del mercado de coleccionismo.`,
    );
  } else {
    paragraphs.push(
      `Su nivel de rareza dentro del catálogo es desconocido por el momento, ya que aún no se ha calculado el percentil de posesión correspondiente.`,
    );
  }

  // ── Profundidad de catálogo (collection-only) ────────────────────────
  if (isCollection) {
    paragraphs.push(
      `La colección reúne en su catálogo público ${fmtCount(header?.totalItems)} items registrados y suma a la fecha ${fmtCount(header?.totalOwners)} coleccionistas con copias declaradas en su inventario, lo que constituye una base medible de su tracción dentro de la comunidad.`,
    );
  }

  // ── Genealogía: editor, tipo, tag (item / version) ──────────────────
  if (isItem || isVersion) {
    const lineage: string[] = [];
    if (related?.publisher?.name) lineage.push(`editorial ${related.publisher.name}`);
    if (related?.collectionType?.name) lineage.push(`tipología ${related.collectionType.name}`);
    if (related?.collectionTag?.name) lineage.push(`tag temático ${related.collectionTag.name}`);
    if (lineage.length) {
      paragraphs.push(
        `Su linaje editorial dentro del catálogo se compone de la ${joinList(lineage, ', la ')}, ejes de clasificación que lo conectan con elementos afines en el ecosistema.`,
      );
    } else {
      paragraphs.push(`Su linaje editorial completo (editorial, tipología y tag) aún no ha sido registrado en el catálogo.`);
    }
  }

  // ── Mercado e historia transaccional ────────────────────────────────
  const txCount = Number(header?.totalTransactionsCount) || 0;
  if (txCount > 0) {
    paragraphs.push(
      `Desde su primera aparición transaccional en la plataforma se han cerrado ${txCount.toLocaleString('es-CO')} operaciones registradas sobre ${name}, movilizando un volumen acumulado equivalente a ${fmtMoney(header?.totalVolumeTraded, cur)}; este histórico constituye la base sobre la cual Collexionis calcula sus indicadores de mercado.`,
    );
    paragraphs.push(
      `Dentro de ese histórico, el precio mínimo registrado fue de ${fmtMoney(header?.marketPriceMin, cur)} y el máximo alcanzó ${fmtMoney(header?.marketPriceMax, cur)}; el precio promedio ponderado se sitúa en ${fmtMoney(header?.marketPriceAvg, cur)} y la mediana en ${fmtMoney(header?.marketPriceMedian, cur)}, calculados sobre ${fmtCount(header?.marketPriceCount)} observaciones de mercado.`,
    );
    if (header?.firstTransactionAt || header?.lastTransactionAt) {
      const first = header?.firstTransactionAt ? formatDate(new Date(header.firstTransactionAt)) : 'una fecha desconocida';
      const last = header?.lastTransactionAt ? formatDate(new Date(header.lastTransactionAt)) : 'fecha desconocida';
      const lastPrice = header?.lastTransactionPrice
        ? fmtMoney(header.lastTransactionPrice, header?.lastTransactionCurrency || cur)
        : 'precio no registrado';
      paragraphs.push(
        `La primera transacción registrada en Collexionis tuvo lugar el ${first}, mientras que la operación más reciente data del ${last}, cerrada en ${lastPrice}.`,
      );
    }
  } else {
    paragraphs.push(
      `Hasta el momento no se han cerrado transacciones registradas sobre ${name} en Collexionis, por lo que su curva de precios y su volumen de mercado se encuentran a la espera de que la actividad comercial entre coleccionistas comience a generarlos.`,
    );
  }

  // ── Coleccionistas (item / version) ─────────────────────────────────
  if (!isCollection) {
    if (Number(header?.totalOwners) > 0) {
      paragraphs.push(
        `En la actualidad, ${fmtCount(header?.totalOwners)} coleccionistas han declarado al menos una copia de este elemento en su inventario público, métrica que alimenta directamente el cálculo de su rareza y de su demanda observada.`,
      );
    } else {
      paragraphs.push(
        `Ningún coleccionista ha reportado todavía copias de este elemento en su inventario, lo que indica que su circulación dentro de la plataforma aún no ha sido capturada o que se trata de un elemento de aparición muy reciente.`,
      );
    }
  }

  // ── Historia pública editable ───────────────────────────────────────
  if (events.length > 0) {
    paragraphs.push(
      `La trazabilidad pública de su ficha cuenta con ${events.length.toLocaleString('es-CO')} eventos aprobados o emitidos automáticamente por la plataforma, todos consultables en la cronología enciclopédica del elemento.`,
    );
  } else {
    paragraphs.push(
      `Aún no se han aprobado eventos en su historia pública editable; cualquier sugerencia futura aceptada por la comunidad quedará registrada de forma permanente en su cronología.`,
    );
  }

  // ── Cierre: registro en el catálogo ─────────────────────────────────
  if (header?.createdAt) {
    paragraphs.push(
      `La ficha de ${name} fue registrada en Collexionis el ${formatDate(new Date(header.createdAt))} y desde entonces forma parte del catálogo público auditable de la plataforma.`,
    );
  } else {
    paragraphs.push(
      `La fecha exacta de incorporación de este elemento al catálogo de Collexionis es desconocida.`,
    );
  }

  return paragraphs;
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
