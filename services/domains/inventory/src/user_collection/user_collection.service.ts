import {
    AcquisitionType,
    CreateUserCollectionDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserCollectionDto,
    UserCollectionResponseDto,
} from '@collexionis/lib/dtos';
import { fetchWithTimeout } from '@collexionis/lib/utils';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../catalog-stats.service';
import { attachInventoryImages, buildInventoryImagesPayload, hasInventoryImageMutation } from '../inventory-image.util';
import { PrismaService } from '../prisma.service';

const TRADING_API_URL = process.env.TRADING_API_URL || 'http://localhost:3008';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

@Injectable()
export class UserCollectionService {
  private readonly logger = new Logger(UserCollectionService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly catalogStats: CatalogStatsService,
  ) {}

  private normalizeNickname(value?: string | null): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    return value.trim().slice(0, 10);
  }

  async create(dto: CreateUserCollectionDto, options?: { lite?: boolean }): Promise<UserCollectionResponseDto> {
    if (!dto.UserId) {
      throw new BadRequestException('Actor id is required');
    }

    // Verify existence and count existing copies in parallel to reduce create latency.
    const [collection, existingCount] = await Promise.all([
      this.prismaService.collection.findUnique({ where: { id: dto.CollectionId } }),
      this.prismaService.userCollection.count({
        where: { UserId: dto.UserId, CollectionId: dto.CollectionId },
      }),
    ]);

    if (!collection) {
      throw new NotFoundException(`Collection with id ${dto.CollectionId} not found`);
    }

    // Permitir múltiples entradas del mismo elemento (el usuario puede tener varias copias con diferentes condiciones)
    const defaultNickname = this.normalizeNickname(`copia ${existingCount + 1}`) || `copia ${existingCount + 1}`;

    const userCollection = await this.prismaService.userCollection.create({
      data: {
        UserId: dto.UserId,
        CollectionId: dto.CollectionId,
        Status: dto.Status || 'Active',
        AcquisitionType: dto.AcquisitionType || 'ManualEntry',
        Condition: dto.Condition || 'NearMint',
        PricePaid: dto.PricePaid,
        Currency: dto.Currency || 'USD',
        CurrentEstimatedValue: dto.CurrentEstimatedValue,
        Location: dto.Location,
        StorageReference: dto.StorageReference,
        Nickname: this.normalizeNickname(dto.Nickname) || defaultNickname,
        Notes: dto.Notes,
        SpecialCharacteristics: dto.SpecialCharacteristics,
        CreatedBy: dto.CreatedBy,
        SourceTransactionId: dto.SourceTransactionId,
      },
      include: {
        inventoryImages: { orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }] },
      },
    });

    await this.syncInventoryImages(userCollection.Id, dto);
    void this.catalogStats.recalculateOnCollectionEntry(dto.CollectionId);

    // Fast path for optimistic clients: avoid expensive re-hydration query on create.
    if (options?.lite) {
      return this.mapToExpandedResponse(userCollection);
    }

    return this.findById(userCollection.Id);
  }

  async findById(id: string): Promise<UserCollectionResponseDto> {
    const userCollection = await this.prismaService.userCollection.findUnique({
      where: { Id: id },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
        collection: {
          include: {
            collectionType: true,
            publisher: true,
            collectionTag: true,
          },
        },
      },
    });

    if (!userCollection) {
      throw new NotFoundException(`UserCollection with id ${id} not found`);
    }

    const progressMap = await this.buildProgressByUserCollection(userCollection.UserId, [userCollection as any]);
    const progress = progressMap.get(String(userCollection.Id));
    const enrichedCollection = this.enrichCollectionPayload((userCollection as any).collection);
    const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
    return {
      ...this.mapToExpandedResponse(userCollection),
      Collection: normalizedCollection,
      CollectionTagName: normalizedCollection?.CollectionTagName,
      PublisherName: normalizedCollection?.PublisherName,
      TagName: normalizedCollection?.TagName,
      totalItemsCount: progress?.totalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
      ownedItemsCount: progress?.ownedItemsCount ?? 0,
      missingItemsCount: progress?.missingItemsCount ?? 0,
      completionPercentage: progress?.completionPercentage ?? 0,
      incomingNewItemsCount: progress?.incomingNewItemsCount ?? 0,
      incomingNewRowsCount: progress?.incomingNewRowsCount ?? 0,
      hasIncomingNewItems:
        Boolean((progress?.incomingNewItemsCount ?? 0) > 0) || String(userCollection?.Status || '') === 'New',
    } as any;
  }

  async findByUserAndCollection(
    userId: string,
    collectionId: string,
  ): Promise<UserCollectionResponseDto> {
    const userCollection = await this.prismaService.userCollection.findFirst({
      where: {
        UserId: userId,
        CollectionId: collectionId,
      },
      orderBy: { CreatedAt: 'desc' },
    });

    if (!userCollection) {
      throw new NotFoundException(
        `UserCollection not found for user ${userId} and collection ${collectionId}`,
      );
    }

    return this.mapToResponse(userCollection);
  }

  async findByUser(
    userId: string,
    status?: OwnershipStatus,
    condition?: ItemCondition,
    acquisitionType?: AcquisitionType,
  ): Promise<any[]> {
    this.logger.log(`[inventory] 🔍 findByUser query: userId=${userId}, status=${status}, condition=${condition}, acquisitionType=${acquisitionType}`);

    const userCollections = await this.prismaService.userCollection.findMany({
      where: {
        UserId: userId,
        ...(status && { Status: status }),
        ...(condition && { Condition: condition }),
        ...(acquisitionType && { AcquisitionType: acquisitionType }),
      },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
        collection: {
          include: {
            collectionType: true,
            publisher: true,
            collectionTag: true,
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    this.logger.log(`[inventory] 📊 findByUser result: found ${userCollections.length} records`);
  const progressMap = await this.buildProgressByUserCollection(userId, userCollections as any[]);

    // Mapear a respuesta enriquecida con datos de la colección + conteos precalculados
    return userCollections.map((uc) => {
      const progress = progressMap.get(String(uc.Id));
      const enrichedCollection = this.enrichCollectionPayload((uc as any).collection);
      const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
      return {
        ...this.mapToExpandedResponse(uc),
        Collection: normalizedCollection,
        CollectionTagName: normalizedCollection?.CollectionTagName,
        PublisherName: normalizedCollection?.PublisherName,
        TagName: normalizedCollection?.TagName,
        totalItemsCount: progress?.totalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
        ownedItemsCount: progress?.ownedItemsCount ?? 0,
        missingItemsCount: progress?.missingItemsCount ?? 0,
        completionPercentage: progress?.completionPercentage ?? 0,
        copiesCount: progress?.copiesCount ?? 0,
        incomingNewItemsCount: progress?.incomingNewItemsCount ?? 0,
        incomingNewRowsCount: progress?.incomingNewRowsCount ?? 0,
        hasIncomingNewItems:
          Boolean((progress?.incomingNewItemsCount ?? 0) > 0) || String((uc as any)?.Status || '') === 'New',
      };
    });
  }

  async findByUserAndCollectionMany(
    userId: string,
    collectionId: string,
  ): Promise<any[]> {
    const userCollections = await this.prismaService.userCollection.findMany({
      where: {
        UserId: userId,
        CollectionId: collectionId,
      },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
        collection: {
          include: {
            collectionType: true,
            publisher: true,
            collectionTag: true,
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });
    const progressMap = await this.buildProgressByUserCollection(userId, userCollections as any[]);

    return userCollections.map((uc) => {
      const progress = progressMap.get(String(uc.Id));
      const enrichedCollection = this.enrichCollectionPayload((uc as any).collection);
      const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
      return {
        ...this.mapToExpandedResponse(uc),
        Collection: normalizedCollection,
        CollectionTagName: normalizedCollection?.CollectionTagName,
        PublisherName: normalizedCollection?.PublisherName,
        TagName: normalizedCollection?.TagName,
        totalItemsCount: progress?.totalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
        ownedItemsCount: progress?.ownedItemsCount ?? 0,
        missingItemsCount: progress?.missingItemsCount ?? 0,
        completionPercentage: progress?.completionPercentage ?? 0,
        copiesCount: progress?.copiesCount ?? 0,
        incomingNewItemsCount: progress?.incomingNewItemsCount ?? 0,
        incomingNewRowsCount: progress?.incomingNewRowsCount ?? 0,
        hasIncomingNewItems:
          Boolean((progress?.incomingNewItemsCount ?? 0) > 0) || String((uc as any)?.Status || '') === 'New',
      };
    });
  }

  async update(
    id: string,
    dto: UpdateUserCollectionDto,
    requestingActorId?: string,
  ): Promise<UserCollectionResponseDto> {
    // Verify exists first
    const existing = await this.findById(id);

    // SECURITY: ownership check — prevent IDOR
    if (requestingActorId && String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user collection');
    }

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User collection is in Trading state and cannot be modified');
    }

    const getField = <T = unknown>(pascalKey: string, camelKey: string): T | undefined => {
      const dtoRecord = dto as Record<string, unknown>;
      if (dtoRecord[pascalKey] !== undefined) return dtoRecord[pascalKey] as T;
      return dtoRecord[camelKey] as T | undefined;
    };

    const nextStatus = getField<string>('Status', 'status') ?? existing.Status;
    if (nextStatus === 'ForSale' || nextStatus === 'ForAuction') {
      const nextEstimatedValue = getField<unknown>('CurrentEstimatedValue', 'currentEstimatedValue');
      const nextPricePaid = getField<unknown>('PricePaid', 'pricePaid');
      const estimatedValue = nextEstimatedValue !== undefined
        ? Number(nextEstimatedValue)
        : Number(existing.CurrentEstimatedValue);
      const pricePaid = nextPricePaid !== undefined
        ? Number(nextPricePaid)
        : Number(existing.PricePaid);
      const hasValuation =
        (Number.isFinite(estimatedValue) && estimatedValue > 0) ||
        (Number.isFinite(pricePaid) && pricePaid > 0);

      if (!hasValuation) {
        throw new BadRequestException('ForSale/ForAuction require CurrentEstimatedValue or PricePaid > 0');
      }
    }

    const marketStatuses = new Set(['ForSale', 'ForTrade', 'ForAuction']);
    const wasListed = marketStatuses.has(String(existing.Status || ''));
    const willBeListed = marketStatuses.has(String(nextStatus || ''));

    const updateData: any = {};
    const updateStatus = getField<unknown>('Status', 'status');
    const updateAcquisitionType = getField<unknown>('AcquisitionType', 'acquisitionType');
    const updateCondition = getField<unknown>('Condition', 'condition');
    const updatePricePaid = getField<unknown>('PricePaid', 'pricePaid');
    const updateCurrency = getField<unknown>('Currency', 'currency');
    const updateCurrentEstimatedValue = getField<unknown>('CurrentEstimatedValue', 'currentEstimatedValue');
    const updateLocation = getField<unknown>('Location', 'location');
    const updateStorageReference = getField<unknown>('StorageReference', 'storageReference');
    const updateNickname = getField<unknown>('Nickname', 'nickname');
    const updateNotes = getField<unknown>('Notes', 'notes');
    const updateSpecialCharacteristics = getField<unknown>('SpecialCharacteristics', 'specialCharacteristics');

    if (updateStatus !== undefined) updateData.Status = updateStatus;
    if (updateAcquisitionType !== undefined) updateData.AcquisitionType = updateAcquisitionType;
    if (updateCondition !== undefined) updateData.Condition = updateCondition;
    if (updatePricePaid !== undefined) updateData.PricePaid = updatePricePaid;
    if (updateCurrency !== undefined) updateData.Currency = updateCurrency;
    if (updateCurrentEstimatedValue !== undefined) updateData.CurrentEstimatedValue = updateCurrentEstimatedValue;
    if (updateLocation !== undefined) updateData.Location = updateLocation;
    if (updateStorageReference !== undefined) updateData.StorageReference = updateStorageReference;
    if (updateNickname !== undefined) updateData.Nickname = this.normalizeNickname(updateNickname as any);
    if (updateNotes !== undefined) updateData.Notes = updateNotes;
    if (updateSpecialCharacteristics !== undefined) updateData.SpecialCharacteristics = updateSpecialCharacteristics;
    updateData.UpdatedAt = new Date();
    // Stamp ListedAt when first transitioning into a marketplace status
    if (willBeListed && !wasListed) updateData.ListedAt = new Date();
    else if (!willBeListed && wasListed) updateData.ListedAt = null;

    await this.prismaService.userCollection.update({
      where: { Id: id },
      data: updateData,
    });

    await this.syncInventoryImages(id, dto);

    const userCollection = await this.prismaService.userCollection.findUnique({
      where: { Id: id },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
    });

    await this.notifyTrackerIfMarketActivation(existing as any, userCollection as any);

    // Recalculate market prices + rarity for the affected collection (fire-and-forget)
    void this.catalogStats.recalculateOnCollectionEntry((existing as any).CollectionId);
  return this.mapToExpandedResponse(userCollection);
  }

  private async notifyTrackerIfMarketActivation(existing: any, updated: any): Promise<void> {
    const marketStatuses = new Set(['ForSale', 'ForTrade', 'ForAuction']);
    if (!marketStatuses.has(String(updated?.Status || ''))) {
      return;
    }

    if (String(existing?.Status || '') === String(updated?.Status || '')) {
      return;
    }

    try {
      const response = await fetchWithTimeout(
        `${TRADING_API_URL}/api/trading/wishlist/internal/process-market-activation`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(SYSTEM_API_KEY ? { 'x-system-key': SYSTEM_API_KEY } : {}),
          },
          body: JSON.stringify({
            assetType: 'USER_COLLECTION',
            assetRecordId: updated.Id,
            ownerActorId: updated.UserId,
            marketStatus: updated.Status,
            targetType: 'collection',
            targetId: updated.CollectionId,
            price: updated.CurrentEstimatedValue ? Number(updated.CurrentEstimatedValue) : updated.PricePaid ? Number(updated.PricePaid) : undefined,
            currency: updated.Currency || 'USD',
          }),
          timeoutMs: 90_000, // Render cold-start safe (~60s wake + buffer)
          serviceName: 'trading-api',
        },
      );

      if (!response.ok) {
        this.logger.warn(`Wishlist tracker trigger failed for userCollection ${updated.Id}: ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(`Wishlist tracker trigger error for userCollection ${updated.Id}: ${String(error)}`);
    }
  }

  async delete(id: string, requestingActorId?: string): Promise<void> {
    // Verify exists first
    const existing = await this.findById(id);

    // SECURITY: ownership check — prevent IDOR
    if (requestingActorId && String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user collection');
    }

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User collection is in Trading state and cannot be deleted');
    }

    await this.prismaService.userCollection.delete({
      where: { Id: id },
    });
  }

  async findByStatus(status: OwnershipStatus): Promise<UserCollectionResponseDto[]> {
    const userCollections = await this.prismaService.userCollection.findMany({
      where: { Status: status },
      orderBy: { CreatedAt: 'desc' },
    });

    return userCollections.map((uc) => this.mapToResponse(uc));
  }

  async findByCondition(condition: ItemCondition): Promise<UserCollectionResponseDto[]> {
    const userCollections = await this.prismaService.userCollection.findMany({
      where: { Condition: condition },
      orderBy: { CreatedAt: 'desc' },
    });

    return userCollections.map((uc) => this.mapToResponse(uc));
  }

  async findByAcquisitionType(
    acquisitionType: AcquisitionType,
  ): Promise<UserCollectionResponseDto[]> {
    const userCollections = await this.prismaService.userCollection.findMany({
      where: { AcquisitionType: acquisitionType },
      orderBy: { CreatedAt: 'desc' },
    });

    return userCollections.map((uc) => this.mapToResponse(uc));
  }

  async getUserCollectionStats(userId: string): Promise<any> {
    const collections = await this.prismaService.userCollection.findMany({
      where: { UserId: userId },
    });

    const stats = {
      totalCollections: collections.length,
      byStatus: {} as Record<string, number>,
      byCondition: {} as Record<string, number>,
      byAcquisitionType: {} as Record<string, number>,
      totalInvested: 0,
      totalEstimatedValue: 0,
    };

    for (const collection of collections) {
      // Status count
      stats.byStatus[collection.Status] =
        (stats.byStatus[collection.Status] || 0) + 1;

      // Condition count
      stats.byCondition[collection.Condition] =
        (stats.byCondition[collection.Condition] || 0) + 1;

      // Acquisition type count
      stats.byAcquisitionType[collection.AcquisitionType] =
        (stats.byAcquisitionType[collection.AcquisitionType] || 0) + 1;

      // Totals
      if (collection.PricePaid) {
        stats.totalInvested += Number(collection.PricePaid);
      }
      if (collection.CurrentEstimatedValue) {
        stats.totalEstimatedValue += Number(collection.CurrentEstimatedValue);
      }
    }

    return stats;
  }

  private mapToResponse(userCollection: any): UserCollectionResponseDto {
    return {
      Id: userCollection.Id,
      UserId: userCollection.UserId,
      CollectionId: userCollection.CollectionId,
      Status: userCollection.Status,
      AcquisitionType: userCollection.AcquisitionType,
      Condition: userCollection.Condition,
      PricePaid: userCollection.PricePaid
        ? Number(userCollection.PricePaid)
        : undefined,
      Currency: userCollection.Currency,
      CurrentEstimatedValue: userCollection.CurrentEstimatedValue
        ? Number(userCollection.CurrentEstimatedValue)
        : undefined,
      Location: userCollection.Location,
      StorageReference: userCollection.StorageReference,
      Nickname: userCollection.Nickname,
      Notes: userCollection.Notes,
      SpecialCharacteristics: userCollection.SpecialCharacteristics,
      CreatedAt: userCollection.CreatedAt,
      UpdatedAt: userCollection.UpdatedAt,
      CreatedBy: userCollection.CreatedBy,
      SourceTransactionId: userCollection.SourceTransactionId,
    };
  }

  private mapToExpandedResponse(userCollection: any): any {
    return attachInventoryImages({
      ...(this.mapToResponse(userCollection) as any),
      inventoryImages: userCollection?.inventoryImages,
    }, 'inventoryImages');
  }

  private async syncInventoryImages(userCollectionId: string, input: any): Promise<void> {
    if (!hasInventoryImageMutation(input)) return;

    const images = buildInventoryImagesPayload(input);
    await this.prismaService.userCollectionImage.deleteMany({ where: { UserCollectionId: userCollectionId } });

    if (!images.length) {
      return;
    }

    await this.prismaService.userCollectionImage.createMany({
      data: images.map((image) => ({
        UserCollectionId: userCollectionId,
        Url: image.url,
        ThumbnailUrl: image.thumbnailUrl,
        AltText: image.altText,
        Caption: image.caption,
        SortOrder: image.sortOrder,
        IsPrimary: image.isPrimary,
        Visibility: image.visibility,
        IsShowcase: image.isShowcase,
      })),
    });
  }

  private enrichCollectionPayload(collection: any) {
    if (!collection) return collection;
    const tagName = collection.collectionTag?.name || collection.collectionTagName || collection.tagName || null;
    return {
      ...collection,
      tagName,
      collectionTagName: tagName,
    };
  }

  private mapCollectionToPascal(collection: any): any {
    if (!collection) return undefined;
    return {
      Id: collection.id,
      Name: collection.name,
      Slug: collection.slug,
      Description: collection.description,
      PrimaryImageUrl: collection.primaryImageUrl,
      ImageUrl: collection.imageUrl,
      Year: collection.year,
      TotalItems: collection.totalItems,
      Rarity: collection.rarity,
      PublisherName: collection.publisher?.name || null,
      CollectionTagName: collection.collectionTagName || collection.tagName || null,
      TagName: collection.tagName || collection.collectionTagName || null,
      Publisher: collection.publisher
        ? {
            Id: collection.publisher.id,
            Name: collection.publisher.name,
          }
        : undefined,
      CollectionTag: collection.collectionTag
        ? {
            Name: collection.collectionTag.name,
          }
        : undefined,
    };
  }

  private async buildProgressByUserCollection(userId: string, userCollections: any[]) {
    const progressByUserCollection = new Map<
      string,
      {
        totalItemsCount: number;
        ownedItemsCount: number;
        missingItemsCount: number;
        copiesCount: number;
        completionPercentage: number;
        incomingNewItemsCount: number;
        incomingNewRowsCount: number;
      }
    >();

    if (!userCollections.length) {
      return progressByUserCollection;
    }

    const normalizedUserCollections = userCollections.filter((uc) => uc?.Id && (uc?.CollectionId || uc?.collection?.id));
    if (!normalizedUserCollections.length) {
      return progressByUserCollection;
    }

    const userCollectionIds = normalizedUserCollections.map((uc) => String(uc.Id));
    const collectionIds = Array.from(
      new Set(
        normalizedUserCollections
          .map((uc) => String(uc.CollectionId || uc.collection?.id || ''))
          .filter(Boolean),
      ),
    );

    const templateItemCounts = collectionIds.length
      ? await this.prismaService.item.groupBy({
          by: ['collectionId'],
          where: { collectionId: { in: collectionIds } },
          _count: { _all: true },
        })
      : [];

    const templateCountMap = new Map<string, number>();
    templateItemCounts.forEach((group: any) => {
      templateCountMap.set(String(group.collectionId), Number(group?._count?._all || 0));
    });

    const groupedCopiesByCollection = new Map<string, any[]>();
    normalizedUserCollections.forEach((uc) => {
      const collectionId = String(uc.CollectionId || uc.collection?.id || '');
      if (!groupedCopiesByCollection.has(collectionId)) {
        groupedCopiesByCollection.set(collectionId, []);
      }
      groupedCopiesByCollection.get(collectionId)?.push(uc);
    });

    const ownedRows = await this.prismaService.userItem.findMany({
      where: {
        UserId: userId,
        item: { collectionId: { in: collectionIds } },
      },
      select: {
        ItemId: true,
        UserCollectionId: true,
        Status: true,
        item: {
          select: {
            collectionId: true,
          },
        },
      },
    });

    const directOwnedItemSetByUserCollection = new Map<string, Set<string>>();
    const directOwnedItemRowCountByUserCollection = new Map<string, number>();
    const userCollectionIdSet = new Set<string>(userCollectionIds);
    const unassignedOwnedItemSetByCollection = new Map<string, Set<string>>();
    const unassignedOwnedItemRowCountByCollection = new Map<string, number>();
    const unassignedNewItemSetByCollection = new Map<string, Set<string>>();
    const unassignedNewItemRowCountByCollection = new Map<string, number>();

    ownedRows.forEach((row: any) => {
      const itemId = String(row?.ItemId || '');
      const rowCollectionId = String(row?.item?.collectionId || '');
      const rowUserCollectionId = row?.UserCollectionId ? String(row.UserCollectionId) : '';
      if (!itemId || !rowCollectionId) return;

      if (rowUserCollectionId && userCollectionIdSet.has(rowUserCollectionId)) {
        if (!directOwnedItemSetByUserCollection.has(rowUserCollectionId)) {
          directOwnedItemSetByUserCollection.set(rowUserCollectionId, new Set<string>());
        }
        directOwnedItemSetByUserCollection.get(rowUserCollectionId)?.add(itemId);
        directOwnedItemRowCountByUserCollection.set(
          rowUserCollectionId,
          (directOwnedItemRowCountByUserCollection.get(rowUserCollectionId) || 0) + 1,
        );
        return;
      }

      if (!unassignedOwnedItemSetByCollection.has(rowCollectionId)) {
        unassignedOwnedItemSetByCollection.set(rowCollectionId, new Set<string>());
      }
      unassignedOwnedItemSetByCollection.get(rowCollectionId)?.add(itemId);
      unassignedOwnedItemRowCountByCollection.set(
        rowCollectionId,
        (unassignedOwnedItemRowCountByCollection.get(rowCollectionId) || 0) + 1,
      );

      if (String((row as any)?.Status || '') === 'New') {
        if (!unassignedNewItemSetByCollection.has(rowCollectionId)) {
          unassignedNewItemSetByCollection.set(rowCollectionId, new Set<string>());
        }
        unassignedNewItemSetByCollection.get(rowCollectionId)?.add(itemId);
        unassignedNewItemRowCountByCollection.set(
          rowCollectionId,
          (unassignedNewItemRowCountByCollection.get(rowCollectionId) || 0) + 1,
        );
      }
    });

    normalizedUserCollections.forEach((uc) => {
      const userCollectionId = String(uc.Id);
      const collectionId = String(uc.CollectionId || uc.collection?.id || '');
      const totalItemsCount = this.getCollectionTotalItemsCount(
        uc.collection,
        templateCountMap.get(collectionId) ?? 0,
      );

      const directSet = directOwnedItemSetByUserCollection.get(userCollectionId) || new Set<string>();
      const directOwnedRowCount = directOwnedItemRowCountByUserCollection.get(userCollectionId) || 0;
      const siblingCopies = groupedCopiesByCollection.get(collectionId) || [];
      const fallbackSet = siblingCopies.length === 1
        ? unassignedOwnedItemSetByCollection.get(collectionId) || new Set<string>()
        : new Set<string>();
      const fallbackOwnedRowCount = siblingCopies.length === 1
        ? unassignedOwnedItemRowCountByCollection.get(collectionId) || 0
        : 0;
      const incomingNewSet = unassignedNewItemSetByCollection.get(collectionId) || new Set<string>();
      const incomingNewRowCount = unassignedNewItemRowCountByCollection.get(collectionId) || 0;

      const ownedItems = new Set<string>([...directSet, ...fallbackSet]);
      const ownedItemsCount = Math.min(totalItemsCount, ownedItems.size);
      const missingItemsCount = Math.max(0, totalItemsCount - ownedItemsCount);
      const totalOwnedRowsCount = directOwnedRowCount + fallbackOwnedRowCount;
      const copiesCount = Math.max(0, totalOwnedRowsCount - ownedItemsCount);
      const completionPercentage = totalItemsCount > 0
        ? Math.round((ownedItemsCount / totalItemsCount) * 100)
        : 0;

      progressByUserCollection.set(userCollectionId, {
        totalItemsCount,
        ownedItemsCount,
        missingItemsCount,
        copiesCount,
        completionPercentage,
        incomingNewItemsCount: incomingNewSet.size,
        incomingNewRowsCount: incomingNewRowCount,
      });
    });

    return progressByUserCollection;
  }

  private collectionHasContainer(collection: any): boolean {
    if (!collection) return false;

    const explicitContainerType = String(collection.containerType || '').toUpperCase();
    if (explicitContainerType && explicitContainerType !== 'NONE') {
      return true;
    }

    const supportsContainer = Boolean(collection.collectionType?.supportsContainer);
    const defaultContainerType = String(collection.collectionType?.defaultContainerType || '').toUpperCase();
    return supportsContainer && Boolean(defaultContainerType && defaultContainerType !== 'NONE');
  }

  /**
   * Regla de completitud:
   * - base = totalItems definido en plantilla (sin contenedor)
   * - +1 si la colección tiene contenedor
   * - fallback al conteo real de Item cuando metadata no esté consistente
   */
  private getCollectionTotalItemsCount(collection: any, templateItemsCount = 0): number {
    const rawBaseTotal = Number(collection?.totalItems);
    const hasValidBaseTotal = Number.isFinite(rawBaseTotal) && rawBaseTotal > 0;
    const hasContainer = this.collectionHasContainer(collection);

    if (hasValidBaseTotal) {
      return Math.max(0, Math.floor(rawBaseTotal) + (hasContainer ? 1 : 0));
    }

    const safeTemplateCount = Number.isFinite(templateItemsCount) && templateItemsCount > 0
      ? Math.floor(templateItemsCount)
      : 0;

    if (safeTemplateCount > 0) {
      return safeTemplateCount;
    }

    return hasContainer ? 1 : 0;
  }

}
