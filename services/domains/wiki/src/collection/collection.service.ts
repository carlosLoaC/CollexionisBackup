import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ContainerType, NumberingType, SuggestionStatus } from '@collexionis/lib/prisma-client';
import { GovernanceEntityType } from '@collexionis/lib/enums';
import { getSimilarityThresholds } from '../algorithms/system-settings.util';
import { PrismaService } from '../prisma.service';
import { attachCatalogImages, buildCatalogImagesPayload, hasCatalogImageMutation } from '../wiki-image.util';
import {
    evaluateSuggestionSimilarity,
    rankDocumentsByQuerySimilarity,
} from '../wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../wiki_suggestions/wiki-template-state-machine.util';
import { registerCreationSuggestionWithGovernance } from '../wiki_suggestions/governance-creation-bridge.util';
import { resilientPost } from '../utils/resilient-fetch';
const GOVERNANCE_URL = process.env.GOVERNANCE_API_URL || 'http://localhost:3005';

const ITEM_VERSION_INCLUDE = {} as const;

const ITEM_INCLUDE = {
  versions: {
    orderBy: { createdAt: 'desc' as const },
    include: ITEM_VERSION_INCLUDE,
  },
};

const COLLECTION_BASE_INCLUDE = {
  collectionType: true,
  publisher: true,
  collectionTag: true,
};

const COLLECTION_DETAIL_INCLUDE = {
  ...COLLECTION_BASE_INCLUDE,
  items: {
    orderBy: { createdAt: 'desc' as const },
    include: ITEM_INCLUDE,
  },
};

@Injectable()
export class CollectionService {
  private readonly logger = new Logger(CollectionService.name);

  constructor(private prisma: PrismaService) {}

  // ============================================
  // BÚSQUEDA CON SIMILITUD
  // ============================================

  async searchWithSimilarity(query: string, publisherId?: string) {
    // Validación de entrada
    if (!query || typeof query !== 'string' || !query.trim()) {
      this.logger.warn(`[Collection Search] Invalid query provided: "${query}"`);
      return {
        allowCreate: true,
        similarCollections: [],
        queryText: query || '',
        highestScore: 0,
      };
    }

    this.logger.log(`[Collection Search] Searching with similarity: "${query}"`);

    try {
      // Obtener colecciones de la BD con relación a collectionTag
      const where = publisherId ? { publisherId } : undefined;
      const collections = await this.prisma.collection.findMany({
        ...(where ? { where } : {}),
        include: {
          collectionTag: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!collections || collections.length === 0) {
        this.logger.log('[Collection Search] No collections found in database');
        return {
          allowCreate: true,
          similarCollections: [],
          queryText: query,
          highestScore: 0,
        };
      }

      // Usar búsqueda básica directa (Automatics es para detectar duplicados al CREAR, no para búsqueda)
      return this.basicSearch(collections, query);
    } catch (error) {
      this.logger.error('[Collection Search] Database error:', error);
      return {
        allowCreate: true,
        similarCollections: [],
        queryText: query,
        highestScore: 0,
      };
    }
  }

  private basicSearch(collections: any[], query: string) {
    if (!query || typeof query !== 'string') {
      return {
        allowCreate: true,
        similarCollections: [],
        queryText: '',
        highestScore: 0,
      };
    }

    const lowerQuery = query.toLowerCase().trim();

    if (!lowerQuery) {
      return {
        allowCreate: true,
        similarCollections: [],
        queryText: query,
        highestScore: 0,
      };
    }

    const results = collections
      .map((col: any) => {
        let score = 0;

        // Buscar en nombre de colección
        if (col.name?.toLowerCase().includes(lowerQuery)) score = 0.8;
        if (col.name?.toLowerCase() === lowerQuery) score = 1.0;

        // Buscar en collectionTag
        if (col.collectionTag?.name?.toLowerCase().includes(lowerQuery)) {
          score = Math.max(score, 0.7); // Si también está en el tag, dar puntuación
        }
        if (col.collectionTag?.name?.toLowerCase() === lowerQuery) {
          score = Math.max(score, 0.9); // Si el tag coincide exactamente, dar puntuación más alta
        }

        // Buscar en descripción
        if (col.description?.toLowerCase().includes(lowerQuery)) {
          score = Math.max(score, 0.6);
        }

        return {
          ...col,
          similarity_score: score,
        };
      })
      .filter((c: any) => c.similarity_score > 0)
      .sort((a: any, b: any) => b.similarity_score - a.similarity_score);

    const highestScore = results.length > 0 ? results[0].similarity_score : 0;
    const allowCreate = highestScore < 0.5;

    return {
      allowCreate,
      similarCollections: results.slice(0, 10),
      queryText: query,
      highestScore,
    };
  }


  async findById(id: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id },
      include: COLLECTION_DETAIL_INCLUDE,
    });
    return this.enrichCollectionGraph(collection);
  }

  async findByIdWithInventory(id: string, userId?: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id },
      include: COLLECTION_DETAIL_INCLUDE,
    });

    if (!collection) {
      return null;
    }

    // Si no hay userId, devolver solo la plantilla
    if (!userId) {
      return this.enrichCollectionGraph(collection);
    }

    // Enriquecer con información de inventario del usuario
    const userCollections = await this.prisma.userCollection.findMany({
      where: { UserId: userId, CollectionId: id },
    });

    return {
      ...this.enrichCollectionGraph(collection),
      userOwnership: userCollections, // Array de copias que el usuario tiene
    };
  }

  async getCollectionItemsWithInventory(collectionId: string, userId?: string) {
    const items = await this.prisma.item.findMany({
      where: { collectionId },
      include: ITEM_INCLUDE,
      orderBy: { number: 'asc', createdAt: 'asc' },
    });

    if (!userId) {
      return items.map((item) => this.enrichItemGraph(item));
    }

    // Enriquecer cada item con información de inventario del usuario
    const enrichedItems = await Promise.all(
      items.map(async (item) => {
        const userItems = await this.prisma.userItem.findMany({
          where: { UserId: userId, ItemId: item.id },
          orderBy: { CreatedAt: 'desc' },
        });

        return {
          ...this.enrichItemGraph(item),
          userOwnership: userItems, // Array de copias que el usuario tiene de este item
          isOwned: userItems.length > 0,
          copiesCount: userItems.length,
        };
      }),
    );

    return enrichedItems;
  }

  async findAll(publisherId?: string) {
    const collections = await this.prisma.collection.findMany({
      where: publisherId ? { publisherId } : undefined,
      include: COLLECTION_BASE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return collections.map((collection) => this.enrichCollectionGraph(collection));
  }

  async create(data: any, userId?: string) {
    // Validar campos requeridos
    if (!data.Name || !data.Name.trim()) {
      throw new BadRequestException('El nombre de la colección es requerido');
    }
    if (!data.CollectionTypeId) {
      throw new BadRequestException('El tipo de colección es requerido');
    }
    if (!data.PublisherId) {
      throw new BadRequestException('El editor/publisher es requerido');
    }

    const existingCollections = await this.prisma.collection.findMany({
      where: data.PublisherId ? { publisherId: data.PublisherId } : undefined,
      select: {
        id: true,
        name: true,
        description: true,
        year: true,
        edition: true,
        series: true,
        totalItems: true,
        numberingType: true,
        containerType: true,
        rarity: true,
        collectionTypeId: true,
        publisherId: true,
        collectionTagId: true,
        metadata: true,
      },
    });

    const similarity = await evaluateSuggestionSimilarity(
      {
        name: data.Name,
        description: data.Description,
        year: data.Year,
        edition: data.Edition,
        series: data.Series,
        totalItems: data.TotalItems,
        numberingType: data.NumberingType,
        containerType: data.ContainerType,
        rarity: data.Rarity,
        collectionTypeId: data.CollectionTypeId,
        publisherId: data.PublisherId,
        collectionTagId: data.CollectionTagId,
        metadata: data.Metadata,
      },
      existingCollections.map((entry) => ({
        id: entry.id,
        name: entry.name,
        data: entry as unknown as Record<string, unknown>,
      })),
      await getSimilarityThresholds(this.prisma, 'collection'),
    );
    const creationState = resolveWikiCreationStateFromSimilarity(similarity.decision);

    if (userId) {
      const actor = await this.prisma.actor.findUnique({ where: { id: userId } });
      if (!actor) {
        throw new BadRequestException(`Actor not found for suggestedBy: ${userId}`);
      }
    }

    // Validar que el publisher existe
    const publisher = await this.prisma.publisher.findUnique({
      where: { id: data.PublisherId },
    });
    if (!publisher) {
      throw new BadRequestException(`Publisher no encontrado: ${data.PublisherId}`);
    }

    // Validar que el collectionType existe
    const collectionType = await this.prisma.collectionType.findUnique({
      where: { id: data.CollectionTypeId },
    });
    if (!collectionType) {
      throw new BadRequestException(`Tipo de colección no encontrado: ${data.CollectionTypeId}`);
    }

    // Obtener el collectionTag si existe para incluirlo en el slug
    let collectionTag = null;
    if (data.CollectionTagId) {
      collectionTag = await this.prisma.collectionTag.findUnique({
        where: { id: data.CollectionTagId },
      });
    }

    // Resolver slug: incluir nombre del tag si existe, para mayor unicidad
    let resolvedSlug = data.Slug;
    if (!resolvedSlug) {
      if (collectionTag) {
        resolvedSlug = `${this.generateSlug(collectionTag.name)}-${this.generateSlug(data.Name)}`;
      } else {
        resolvedSlug = this.generateSlug(data.Name);
      }
    }

    const existingSameSlugAndType = await this.prisma.collection.findFirst({
      where: { slug: resolvedSlug, collectionTypeId: data.CollectionTypeId },
      select: { id: true, name: true, publisherId: true },
    });
    if (existingSameSlugAndType) {
      throw new BadRequestException(
        `Ya existe una colección con el mismo slug y tipo de colección. ` +
        `Nombre existente: "${existingSameSlugAndType.name}". ` +
        `Cambia el nombre (slug) o el tipo de colección.`
      );
    }

    // Crear la colección
    const collection = await this.prisma.collection.create({
      data: {
        name: data.Name,
        slug: resolvedSlug,
        description: data.Description,
        collectionTypeId: data.CollectionTypeId,
        publisherId: data.PublisherId,
        collectionTagId: data.CollectionTagId,
        year: data.Year,
        edition: data.Edition,
        series: data.Series,
        totalItems: data.TotalItems ?? null,
        numberingType: data.NumberingType ?? 'NONE',
        containerType: data.ContainerType ?? null,
        rarity: data.Rarity,
        releaseDate: data.ReleaseDate,
        discontinuedDate: data.DiscontinuedDate,
        isLimitedEdition: data.IsLimitedEdition ?? false,
        totalPrintRun: data.TotalPrintRun,
        metadata: data.Metadata ?? {},
        suggestedBy: userId,
        suggestionStatus: creationState.status,
        similarityMatches: similarity.matches as any,
        approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
        thumbnailUrl: data.ThumbnailUrl,
        imageUrl: data.ImageUrl,
        officialUrl: data.OfficialUrl,
      },
      include: COLLECTION_BASE_INCLUDE,
    });

    await this.syncCollectionCatalogImages(collection.id, data);

    // Register governance creation suggestion (parent only). Derived items
    // inherit the parent's status; cascade on approval/rejection is handled
    // by the governance applyWikiCreationDecision routine.
    void registerCreationSuggestionWithGovernance({
      entityType: GovernanceEntityType.COLLECTION,
      tableName: 'Collection',
      entityId: collection.id,
      newValue: collection.name,
      wikiStatus: creationState.status,
      actorId: userId ?? null,
    });

    // Marketing auto-publication: announce the new collection on the home feed.
    // Only when the collection is publicly visible (APPROVED) — never announce
    // pending or rejected entries. Fire-and-forget so a slow social store never
    // blocks collection creation. Uses a Collexionis-branded SystemPost (avatar
    // is rendered locally on mobile from the bundle, so this adds zero egress).
    if (creationState.status === SuggestionStatus.APPROVED) {
      void this.publishCollectionLaunchSystemPost({
        collectionId: collection.id,
        collectionName: collection.name,
        collectionYear: (collection as any).year ?? null,
        collectionImageUrl: (collection as any).imageUrl ?? (collection as any).thumbnailUrl ?? null,
        publisherName: publisher.name,
      });
    }

    // Si tiene totalItems > 0, crear items automáticamente
    if (data.TotalItems && data.TotalItems > 0) {
      this.logger.log(`[Collection Create] Creating ${data.TotalItems} items for collection ${collection.id}`);
      const itemsToCreate = [];

      // Generar slug base con nombre de la colección para unicidad global
      const collectionSlugBase = this.generateSlug(collection.name);

      // Items derivados heredan el estado de gobernanza de la colección madre.
      // Si la colección fue auto-aprobada (e.g. AUTO_APPROVED_FROM_NONE) sus
      // items no deben quedar en PENDING — eso bloqueaba el flujo de inventario.
      const inheritedStatus: SuggestionStatus = creationState.status;
      const inheritedApprovedAt =
        inheritedStatus === SuggestionStatus.APPROVED ? new Date() : null;
      const inheritedApprovedBy =
        inheritedStatus === SuggestionStatus.APPROVED ? userId : null;

      // Si tiene contenedor (hasContainer = true), crear item 0 como contenedor/álbum
      if (data.HasContainer && data.ContainerType) {
        // Mapeo de ContainerType a nombre legible
        const containerTypeNames: Record<string, string> = {
          ALBUM: 'Álbum',
          BINDER: 'Clasificador',
          BOX: 'Caja',
          CASE: 'Estuche',
          FOLDER: 'Carpeta',
          FRAME: 'Marco',
          NONE: 'Contenedor',
        };

        const containerName = containerTypeNames[data.ContainerType] || data.ContainerType;

        this.logger.log(`[Collection Create] Creating container item (Item 0) with type ${data.ContainerType} for collection ${collection.id}`);
        itemsToCreate.push({
          collectionId: collection.id,
          name: containerName,
          slug: `${collectionSlugBase}-contenedor`,
          number: '0',
          year: collection.year ?? null,
          description: `${containerName} de la colección`,
          isChase: false,
          isPromo: false,
          isError: false,
          metadata: {},
          similarityMatches: [],
          suggestionStatus: inheritedStatus,
          suggestedBy: userId,
          approvedBy: inheritedApprovedBy,
          approvedAt: inheritedApprovedAt,
        });
      }

      // Crear items desde 1 hasta totalItems
      for (let i = 1; i <= data.TotalItems; i++) {
        itemsToCreate.push({
          collectionId: collection.id,
          name: `Item ${i}`,
          slug: `${collectionSlugBase}-item-${i}`,
          number: data.NumberingType && data.NumberingType !== 'NONE' ? String(i) : null,
          year: collection.year ?? null,
          isChase: false,
          isPromo: false,
          isError: false,
          metadata: {},
          similarityMatches: [],
          suggestionStatus: inheritedStatus,
          suggestedBy: userId,
          approvedBy: inheritedApprovedBy,
          approvedAt: inheritedApprovedAt,
        });
      }

      // Insertar items; usar inserción individual para obtener errores detallados en caso de fallo
      let inserted = 0;
      for (const it of itemsToCreate) {
        try {
          await this.prisma.item.create({ data: it as any });
          inserted++;
        } catch (e) {
          this.logger.error(`[Collection Create] Failed to insert item at index ${inserted}: ${JSON.stringify(it)} -> ${(e as any)?.message}`);
          throw e;
        }
      }

      this.logger.log(`[Collection Create] Created ${itemsToCreate.length} items`);
    }

    const refreshedCollection = await this.prisma.collection.findUnique({
      where: { id: collection.id },
      include: COLLECTION_BASE_INCLUDE,
    });

    return this.enrichCollectionGraph(refreshedCollection);
  }

  async update(id: string, data: any) {
    await this.prisma.collection.update({
      where: { id },
      data: {
        name: data.Name,
        slug: data.Slug,
        description: data.Description,
        year: data.Year,
        edition: data.Edition,
        series: data.Series,
        totalItems: data.TotalItems,
        numberingType: data.NumberingType,
        containerType: data.ContainerType,
        rarity: data.Rarity,
        releaseDate: data.ReleaseDate,
        discontinuedDate: data.DiscontinuedDate,
        isLimitedEdition: data.IsLimitedEdition,
        totalPrintRun: data.TotalPrintRun,
        metadata: data.Metadata,
        updatedAt: new Date(),
        thumbnailUrl: data.ThumbnailUrl,
        imageUrl: data.ImageUrl,
        officialUrl: data.OfficialUrl,
      },
      include: COLLECTION_BASE_INCLUDE,
    });

    if (data?.Year !== undefined && data?.Year !== null) {
      const nextYear = Number(data.Year);
      if (Number.isFinite(nextYear)) {
        const normalizedYear = Math.trunc(nextYear);
        await this.prisma.item.updateMany({
          where: { collectionId: id },
          data: { year: normalizedYear },
        });
        await this.prisma.itemVersion.updateMany({
          where: { item: { collectionId: id } },
          data: { year: normalizedYear },
        });
      }
    }

    await this.syncCollectionCatalogImages(id, data);

    const updatedCollection = await this.prisma.collection.findUnique({
      where: { id },
      include: COLLECTION_BASE_INCLUDE,
    });

    return this.enrichCollectionGraph(updatedCollection);
  }

  async delete(id: string) {
    return this.prisma.collection.delete({
      where: { id },
    });
  }

  /**
   * Detectar duplicados usando Automatics al CREAR una nueva colección
   * Analiza toda la fila completa: nombre, publisher, edition, year, quantity, etc.
   * Retorna duplicados potenciales si existen con puntuación >= 0.8
   */
  async detectDuplicatesOnCreate(data: any) {
    try {
      // Obtener todas las colecciones existentes
      const existingCollections = await this.prisma.collection.findMany({
        include: { publisher: true },
      });

      if (!existingCollections || existingCollections.length === 0) {
        return {
          hasDuplicates: false,
          potentialDuplicates: [],
          message: 'No existing collections to compare',
        };
      }

      // Construir documento de búsqueda con todos los campos relevantes
      const newCollectionContent = `
        ${data.name || ''}
        ${data.description || ''}
        ${data.series || ''}
        ${data.edition || ''}
        ${data.year || ''}
        ${data.totalItems || ''}
        ${data.publisher?.name || ''}
        ${data.collectionTag?.name || ''}
      `.trim();

      const ranked = rankDocumentsByQuerySimilarity(
        newCollectionContent,
        existingCollections as any[],
        (col: any) =>
          `
            ${col.name}
            ${col.description || ''}
            ${col.series || ''}
            ${col.edition || ''}
            ${col.year || ''}
            ${col.totalItems || ''}
            ${col.publisher?.name || ''}
            ${col.collectionTag?.name || ''}
          `.trim(),
      );

      const potentialDuplicates = ranked
        .filter((r: any) => Number(r.similarity_score) >= 0.8)
        .map((r: any) => ({
          id: r.id,
          name: r.name,
          publisher: r.publisher?.name,
          similarity: (Number(r.similarity_score) * 100).toFixed(2) + '%',
        }));

      const hasDuplicates = potentialDuplicates.length > 0;
      this.logger.log(
        `[Duplicate Detection] Found ${potentialDuplicates.length} potential duplicates (score >= 0.8)`,
      );

      return {
        hasDuplicates,
        potentialDuplicates,
        message: hasDuplicates
          ? `Found ${potentialDuplicates.length} similar collection(s) in the database`
          : 'No duplicates detected',
      };
    } catch (error) {
      this.logger.error('[Duplicate Detection] Unexpected error:', error);
      return {
        hasDuplicates: false,
        potentialDuplicates: [],
        message: 'Error during duplicate detection',
      };
    }
  }

  async updateWithSuggestionLogic(id: string, data: any, actorId?: string) {
    const current = await this.prisma.collection.findUnique({
      where: { id },
    });
    if (!current) throw new BadRequestException(`Collection ${id} not found`);

    const fields = ['name', 'description', 'year', 'edition', 'series', 'totalItems',
      'numberingType', 'containerType', 'rarity', 'thumbnailUrl', 'imageUrl', 'officialUrl'];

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
      const hasExistingCatalogImage = Boolean(current.imageUrl || current.thumbnailUrl);

      if (!hasExistingCatalogImage) {
        directCatalogImageUpdate = {
          imageUrl: catalogImages[0]?.url,
          thumbnailUrl: catalogImages[0]?.thumbnailUrl,
          primaryImageUrl: catalogImages[0]?.url,
        };
      } else {
        try {
          const response = await resilientPost(
            `${GOVERNANCE_URL}/api/governance/suggestions`,
            {
              entityType: 'COLLECTION',
              tableName: 'Collection',
              fieldName: 'imageUrl',
              entityId: id,
              oldValue: current.imageUrl || current.thumbnailUrl || null,
              newValue: catalogImages[0]?.url || null,
              payload: {
                operation: 'REPLACE_PRIMARY_IMAGE',
                imageUrl: catalogImages[0]?.url || null,
                thumbnailUrl: catalogImages[0]?.thumbnailUrl || null,
              },
            },
            {
              headers: actorId ? { 'X-Actor-Id': actorId } : {},
              label: 'wiki.collection->governance.suggestions(imageUrl)',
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
            entityType: 'COLLECTION',
            tableName: 'Collection',
            fieldName: s.field,
            entityId: id,
            oldValue: toGovernanceValue(s.currentValue),
            newValue: toGovernanceValue(s.proposedValue),
          },
          {
            headers: actorId ? { 'X-Actor-Id': actorId } : {},
            label: `wiki.collection->governance.suggestions(${s.field})`,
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

    const updatedCollection = await this.prisma.collection.findUnique({
      where: { id },
      include: COLLECTION_BASE_INCLUDE,
    });
    return this.enrichCollectionGraph(updatedCollection);
  }

  async patchContainerTypeAndMaterialize(
    id: string,
    containerType: string | null | undefined,
    actorId?: string,
  ) {
    const normalized = this.normalizeContainerType(containerType);

    const updated = await this.prisma.collection.update({
      where: { id },
      data: {
        containerType: normalized,
        updatedAt: new Date(),
      },
      include: { collectionType: true, publisher: true },
    });

    if (normalized && normalized !== 'NONE') {
      await this.ensureContainerItem(id, normalized, actorId);
    }

    return this.prisma.collection.findUnique({
      where: { id },
      include: { collectionType: true, publisher: true },
    });
  }

  async patchTotalItemsAndMaterialize(id: string, totalItems: number, actorId?: string) {
    if (!Number.isFinite(Number(totalItems))) {
      throw new BadRequestException('totalItems must be a valid number');
    }

    const safeTarget = Math.max(0, Math.trunc(Number(totalItems) || 0));

    await this.prisma.collection.update({
      where: { id },
      data: {
        totalItems: safeTarget,
        updatedAt: new Date(),
      },
    });

    await this.materializeCollectionItemCount(id, safeTarget, actorId);

    return this.prisma.collection.findUnique({
      where: { id },
      include: { collectionType: true, publisher: true },
    });
  }

  async patchNumberingTypeAndMaterialize(id: string, numberingType: string | null | undefined) {
    const normalized = this.normalizeNumberingType(numberingType);

    await this.prisma.collection.update({
      where: { id },
      data: {
        numberingType: normalized,
        updatedAt: new Date(),
      },
    });

    await this.materializeCollectionNumbering(id, normalized);

    return this.prisma.collection.findUnique({
      where: { id },
      include: { collectionType: true, publisher: true },
    });
  }

  private normalizeContainerType(value: string | null | undefined): ContainerType | null {
    if (!value) return null;
    const normalized = String(value).trim().toUpperCase() as ContainerType;
    const allowed = new Set<ContainerType>([
      ContainerType.ALBUM,
      ContainerType.BINDER,
      ContainerType.BOX,
      ContainerType.CASE,
      ContainerType.FOLDER,
      ContainerType.FRAME,
      ContainerType.NONE,
    ]);
    if (!allowed.has(normalized)) return null;
    return normalized;
  }

  private normalizeNumberingType(value: string | null | undefined): NumberingType {
    const normalized = String(value || NumberingType.NONE).trim().toUpperCase() as NumberingType;
    const allowed = new Set<NumberingType>([
      NumberingType.NUMBERED,
      NumberingType.ALPHANUMERIC,
      NumberingType.CUSTOM,
      NumberingType.NONE,
    ]);
    return allowed.has(normalized) ? normalized : NumberingType.NONE;
  }

  private async ensureContainerItem(collectionId: string, containerType: ContainerType, actorId?: string) {
    const existing = await this.prisma.item.findFirst({
      where: { collectionId, number: '0' },
      select: { id: true },
    });

    const containerName = this.containerTypeLabel(containerType);
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      select: { name: true, year: true, suggestionStatus: true },
    });

    const collectionSlugBase = this.generateSlug(collection?.name || 'collection');
    const inheritedStatus = collection?.suggestionStatus ?? SuggestionStatus.PENDING;
    const inheritedApprovedAt =
      inheritedStatus === SuggestionStatus.APPROVED ? new Date() : null;
    const inheritedApprovedBy =
      inheritedStatus === SuggestionStatus.APPROVED ? actorId ?? null : null;

    if (!existing) {
      await this.prisma.item.create({
        data: {
          collectionId,
          name: containerName,
          slug: `${collectionSlugBase}-contenedor`,
          number: '0',
          year: collection?.year ?? null,
          description: `${containerName} de la colección`,
          isChase: false,
          isPromo: false,
          isError: false,
          metadata: {},
          similarityMatches: [],
          suggestionStatus: inheritedStatus,
          suggestedBy: actorId,
          approvedBy: inheritedApprovedBy,
          approvedAt: inheritedApprovedAt,
        },
      });
      return;
    }

    await this.prisma.item.update({
      where: { id: existing.id },
      data: {
        name: containerName,
        description: `${containerName} de la colección`,
        updatedAt: new Date(),
      },
    });
  }

  private async materializeCollectionItemCount(collectionId: string, targetTotal: number, actorId?: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      select: { name: true, numberingType: true, year: true, suggestionStatus: true },
    });
    if (!collection) {
      throw new BadRequestException(`Collection ${collectionId} not found`);
    }

    const inheritedStatus = collection.suggestionStatus ?? SuggestionStatus.PENDING;
    const inheritedApprovedAt =
      inheritedStatus === SuggestionStatus.APPROVED ? new Date() : null;
    const inheritedApprovedBy =
      inheritedStatus === SuggestionStatus.APPROVED ? actorId ?? null : null;

    const allItems = await this.prisma.item.findMany({
      where: { collectionId },
      select: { id: true, number: true, createdAt: true, name: true },
      orderBy: [{ createdAt: 'asc' }],
    });

    const templateItems = allItems.filter((item) => String(item.number || '') !== '0');

    if (collection.numberingType === 'NONE') {
      const current = templateItems.length;
      if (current < targetTotal) {
        const missing = targetTotal - current;
        const slugBase = this.generateSlug(collection.name || 'collection');
        for (let i = 0; i < missing; i += 1) {
          const index = current + i + 1;
          await this.prisma.item.create({
            data: {
              collectionId,
              name: `Item ${index}`,
              slug: `${slugBase}-item-${index}`,
              number: null,
              year: collection.year ?? null,
              isChase: false,
              isPromo: false,
              isError: false,
              metadata: {},
              similarityMatches: [],
              suggestionStatus: inheritedStatus,
              suggestedBy: actorId,
              approvedBy: inheritedApprovedBy,
              approvedAt: inheritedApprovedAt,
            },
          });
        }
      } else if (current > targetTotal) {
        const toDelete = templateItems
          .slice(targetTotal)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        for (const item of toDelete) {
          await this.prisma.item.delete({ where: { id: item.id } });
        }
      }

      return;
    }

    const numericItems = templateItems
      .map((item) => ({
        ...item,
        parsed: Number(String(item.number || '').trim()),
      }))
      .filter((item) => Number.isFinite(item.parsed) && item.parsed > 0);

    const existingByNumber = new Map<number, string>();
    for (const item of numericItems) {
      if (!existingByNumber.has(item.parsed)) {
        existingByNumber.set(item.parsed, item.id);
      }
    }

    const slugBase = this.generateSlug(collection.name || 'collection');

    for (let n = 1; n <= targetTotal; n += 1) {
      if (existingByNumber.has(n)) continue;
      await this.prisma.item.create({
        data: {
          collectionId,
          name: `Item ${n}`,
          slug: `${slugBase}-item-${n}`,
          number: String(n),
          year: collection.year ?? null,
          isChase: false,
          isPromo: false,
          isError: false,
          metadata: {},
          similarityMatches: [],
          suggestionStatus: inheritedStatus,
          suggestedBy: actorId,
          approvedBy: inheritedApprovedBy,
          approvedAt: inheritedApprovedAt,
        },
      });
    }

    const surplus = numericItems
      .filter((item) => item.parsed > targetTotal)
      .sort((a, b) => b.parsed - a.parsed);

    for (const item of surplus) {
      await this.prisma.item.delete({ where: { id: item.id } });
    }
  }

  private async materializeCollectionNumbering(collectionId: string, numberingType: NumberingType) {
    const items = await this.prisma.item.findMany({
      where: { collectionId },
      select: { id: true, number: true, name: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }],
    });

    const templateItems = items.filter((item) => String(item.number || '') !== '0');

    if (numberingType === NumberingType.NONE) {
      for (let i = 0; i < templateItems.length; i += 1) {
        const item = templateItems[i];
        const currentName = String(item.name || '');
        const shouldRename = /^Item\s+\d+$/i.test(currentName) || /^Item\s+[A-Z0-9-]+$/i.test(currentName);
        await this.prisma.item.update({
          where: { id: item.id },
          data: {
            number: null,
            name: shouldRename ? `Item ${i + 1}` : item.name,
            updatedAt: new Date(),
          },
        });
      }
      return;
    }

    // Two-phase renumbering avoids unique (collectionId, number) collisions.
    for (const item of templateItems) {
      await this.prisma.item.update({
        where: { id: item.id },
        data: {
          number: `TMP-${item.id}`,
          updatedAt: new Date(),
        },
      });
    }

    for (let i = 0; i < templateItems.length; i += 1) {
      const index = i + 1;
      const item = templateItems[i];
      const nextNumber = this.buildItemNumber(index, numberingType);
      const currentName = String(item.name || '');
      const shouldRename = /^Item\s+\d+$/i.test(currentName) || /^Item\s+[A-Z0-9-]+$/i.test(currentName);

      await this.prisma.item.update({
        where: { id: item.id },
        data: {
          number: nextNumber,
          name: shouldRename ? `Item ${nextNumber ?? index}` : item.name,
          updatedAt: new Date(),
        },
      });
    }
  }

  private buildItemNumber(index: number, numberingType: NumberingType): string | null {
    if (numberingType === NumberingType.NONE) return null;
    if (numberingType === NumberingType.NUMBERED) return String(index);
    if (numberingType === NumberingType.CUSTOM) return `CUST-${String(index).padStart(3, '0')}`;
    const alpha = this.alphaIndex(index);
    return `${alpha}-${String(index).padStart(3, '0')}`;
  }

  private alphaIndex(n: number): string {
    let value = Math.max(1, Math.trunc(n));
    let result = '';
    while (value > 0) {
      const rem = (value - 1) % 26;
      result = String.fromCharCode(65 + rem) + result;
      value = Math.floor((value - 1) / 26);
    }
    return result;
  }

  private containerTypeLabel(containerType: ContainerType): string {
    const labels: Record<string, string> = {
      ALBUM: 'Álbum',
      BINDER: 'Clasificador',
      BOX: 'Caja',
      CASE: 'Estuche',
      FOLDER: 'Carpeta',
      FRAME: 'Marco',
      NONE: 'Contenedor',
    };
    return labels[containerType] || containerType;
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '')
      .replace(/-+/g, '-');
  }

  /**
   * Marketing auto-publication on collection launch.
   *
   * Drops a Collexionis-branded SystemPost on the home feed announcing that a
   * new collection is now catalogable in the app. Tone is inspirational and
   * informative: explicitly invites collectors to log what they have, mark
   * what they need, and connect with others on the same journey.
   *
   * Idempotent by `relatedCollectionId + templateKey` so accidental double
   * calls (e.g. wiki edits that flip APPROVED state) never produce duplicates.
   * Fire-and-forget at the call site — never block collection creation on a
   * social store hiccup.
   */
  private async publishCollectionLaunchSystemPost(args: {
    collectionId: string;
    collectionName: string;
    collectionYear: number | null;
    collectionImageUrl: string | null;
    publisherName: string;
  }): Promise<void> {
    const TEMPLATE_KEY = 'collection.launch.announcement';
    try {
      const existing = await this.prisma.systemPost.findFirst({
        where: {
          templateKey: TEMPLATE_KEY,
          relatedCollectionId: args.collectionId,
        },
        select: { id: true },
      });
      if (existing) return;

      const yearSuffix = args.collectionYear ? ` (${args.collectionYear})` : '';
      const title = `¡${args.collectionName} ya está en Collexionis!`;
      const renderedBody =
        `Acabamos de habilitar ${args.collectionName}${yearSuffix} de ${args.publisherName} en Collexionis. ` +
        `Ahora puedes catalogar lo que tienes, marcar lo que te falta y conectar con coleccionistas ` +
        `que están armando esta misma historia. Tu colección merece estar viva. ¡Empieza hoy!`;

      await this.prisma.systemPost.create({
        data: {
          templateKey: TEMPLATE_KEY,
          templateData: {
            distributionBucket: 'relevance',
            rankingSeedScore: 0.88,
            collectionId: args.collectionId,
            publisherName: args.publisherName,
            ctaKey: 'collection.launch.cta.start',
          },
          relatedCollectionId: args.collectionId,
          title,
          renderedBody,
          imageUrl: args.collectionImageUrl ?? null,
        },
      });

      this.logger.log(
        `publishCollectionLaunchSystemPost: announced collection=${args.collectionId} name="${args.collectionName}"`,
      );
    } catch (error) {
      this.logger.warn(
        `publishCollectionLaunchSystemPost failed for collection=${args.collectionId}: ${String(error)}`,
      );
    }
  }

  private async syncCollectionCatalogImages(collectionId: string, data: any): Promise<void> {
    if (!hasCatalogImageMutation(data)) return;

    const images = buildCatalogImagesPayload(data);
    const primaryImage = images.find((image) => image.isPrimary) || images[0];
    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        imageUrl: primaryImage?.url ?? null,
        thumbnailUrl: primaryImage?.thumbnailUrl ?? null,
      },
    });
  }

  private enrichVersionGraph(version: any) {
    return attachCatalogImages(version);
  }

  private enrichItemGraph(item: any) {
    if (!item) return item;
    const enrichedItem = attachCatalogImages(item) as any;
    if (Array.isArray(enrichedItem?.versions)) {
      enrichedItem.versions = enrichedItem.versions.map((version: any) => this.enrichVersionGraph(version));
    }
    return enrichedItem;
  }

  private enrichCollectionGraph(collection: any) {
    if (!collection) return collection;
    const enrichedCollection = attachCatalogImages(collection) as any;
    if (Array.isArray(enrichedCollection?.items)) {
      enrichedCollection.items = enrichedCollection.items.map((item: any) => this.enrichItemGraph(item));
    }
    return enrichedCollection;
  }
}
