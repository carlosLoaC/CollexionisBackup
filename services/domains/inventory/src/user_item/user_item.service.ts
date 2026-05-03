import {
    AcquisitionType,
    BulkCreateUserItemsDto,
    BulkCreateUserItemsResponseDto,
    CreateUserItemDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserItemDto,
    UserItemResponseDto,
} from '@collexionis/lib/dtos';
import { fetchWithTimeout } from '@collexionis/lib/utils';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../catalog-stats.service';
import { attachInventoryImages, buildInventoryImagesPayload, hasInventoryImageMutation } from '../inventory-image.util';
import { PrismaService } from '../prisma.service';

const TRADING_API_URL = process.env.TRADING_API_URL || 'http://localhost:3008';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

@Injectable()
export class UserItemService {
  private readonly logger = new Logger(UserItemService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly catalogStats: CatalogStatsService,
  ) {}

  private normalizeNickname(value?: string | null): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    return value.trim().slice(0, 10);
  }

  async create(dto: CreateUserItemDto, options?: { lite?: boolean }): Promise<UserItemResponseDto> {
    if (!dto.UserId) {
      throw new BadRequestException('Actor id is required');
    }

    // Verify existence and count existing copies in parallel to reduce create latency.
    const [item, existingCount] = await Promise.all([
      this.prismaService.item.findUnique({ where: { id: dto.ItemId } }),
      this.prismaService.userItem.count({
        where: { UserId: dto.UserId, ItemId: dto.ItemId },
      }),
    ]);

    if (!item) {
      throw new NotFoundException(`Item with id ${dto.ItemId} not found`);
    }

    if (dto.UserCollectionId) {
      const targetUserCollection = await this.prismaService.userCollection.findFirst({
        where: {
          Id: dto.UserCollectionId,
          UserId: dto.UserId,
        },
        select: {
          Id: true,
          CollectionId: true,
        },
      });

      if (!targetUserCollection) {
        throw new BadRequestException('Target userCollectionId is invalid for this actor');
      }

      if (String(targetUserCollection.CollectionId) !== String((item as any).collectionId || '')) {
        throw new BadRequestException('Target userCollectionId does not belong to the same collection as itemId');
      }

      const recycledIncoming = await this.prismaService.userItem.findFirst({
        where: {
          UserId: dto.UserId,
          ItemId: dto.ItemId,
          UserCollectionId: null,
          Status: 'New',
        },
        include: {
          inventoryImages: {
            orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
          },
        },
        orderBy: [{ UpdatedAt: 'desc' }, { CreatedAt: 'desc' }],
      });

      if (recycledIncoming) {
        const reassigned = await this.prismaService.userItem.update({
          where: { Id: recycledIncoming.Id },
          data: {
            UserCollectionId: dto.UserCollectionId,
            Status: dto.Status || 'Active',
            UpdatedAt: new Date(),
          },
          include: {
            inventoryImages: {
              orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
            },
          },
        });

        await this.syncInventoryImages(reassigned.Id, dto);
        void this.catalogStats.recalculateOnItemEntry(dto.ItemId);

        if (options?.lite) {
          return this.mapToExpandedResponse(reassigned) as any;
        }

        return this.findById(reassigned.Id);
      }
    }

    // Permitir múltiples entradas del mismo elemento (el usuario puede tener varias copias)
    const defaultNickname = this.normalizeNickname(`copia ${existingCount + 1}`) || `copia ${existingCount + 1}`;

    const userItem = await this.prismaService.userItem.create({
      data: {
        UserId: dto.UserId,
        ItemId: dto.ItemId,
        UserCollectionId: dto.UserCollectionId,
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
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
    });

    await this.syncInventoryImages(userItem.Id, dto);
    void this.catalogStats.recalculateOnItemEntry(dto.ItemId);

    // Fast path for optimistic clients: avoid expensive re-hydration query on create.
    if (options?.lite) {
      return this.mapToExpandedResponse(userItem) as any;
    }

    return this.findById(userItem.Id);
  }

  /**
   * Bulk-create copies for many items in a single transaction.
   * Designed for the "rapid checklist tap" flow: the client batches taps over a
   * debounce window and sends one request, drastically reducing API pressure
   * and eliminating per-item race conditions on the `copia N` counter.
   *
   * Constraints:
   *  - At most 200 copies total per request (sum of Count across entries).
   *  - Each entry's UserCollectionId is validated to belong to the actor.
   *  - Returns a CopiesByItemId map so the client can reconcile state without
   *    a heavy refetch.
   */
  async bulkCreate(
    dto: BulkCreateUserItemsDto,
    actorId: string,
  ): Promise<BulkCreateUserItemsResponseDto> {
    if (!actorId) throw new BadRequestException('Actor id is required');
    if (!Array.isArray(dto.Entries) || dto.Entries.length === 0) {
      return { Created: 0, CopiesByItemId: {} };
    }

    const MAX_COPIES_PER_REQUEST = 200;
    const MAX_COPIES_PER_ENTRY = 50;

    // Normalize: collapse duplicate ItemIds into a single entry summing Count.
    const normalized = new Map<string, { ItemId: string; UserCollectionId?: string; Count: number; Status?: OwnershipStatus; Condition?: ItemCondition; AcquisitionType?: AcquisitionType }>();
    let totalRequested = 0;
    for (const entry of dto.Entries) {
      if (!entry?.ItemId) continue;
      const count = Math.min(Math.max(1, Number(entry.Count) || 1), MAX_COPIES_PER_ENTRY);
      const key = `${entry.ItemId}::${entry.UserCollectionId || ''}`;
      const existing = normalized.get(key);
      if (existing) {
        existing.Count = Math.min(existing.Count + count, MAX_COPIES_PER_ENTRY);
      } else {
        normalized.set(key, {
          ItemId: entry.ItemId,
          UserCollectionId: entry.UserCollectionId,
          Count: count,
          Status: entry.Status,
          Condition: entry.Condition,
          AcquisitionType: entry.AcquisitionType,
        });
      }
      totalRequested += count;
      if (totalRequested > MAX_COPIES_PER_REQUEST) {
        throw new BadRequestException(`Bulk request exceeds ${MAX_COPIES_PER_REQUEST} copies`);
      }
    }

    const entries = Array.from(normalized.values());
    if (entries.length === 0) return { Created: 0, CopiesByItemId: {} };

    // Pre-flight: validate items exist and (when provided) collections belong to actor and match item.
    const itemIds = Array.from(new Set(entries.map((e) => e.ItemId)));
    const collectionIds = Array.from(
      new Set(entries.map((e) => e.UserCollectionId).filter((v): v is string => !!v)),
    );

    const [items, userCollections, existingCounts] = await Promise.all([
      this.prismaService.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, collectionId: true },
      }),
      collectionIds.length
        ? this.prismaService.userCollection.findMany({
            where: { Id: { in: collectionIds }, UserId: actorId },
            select: { Id: true, CollectionId: true },
          })
        : Promise.resolve([] as Array<{ Id: string; CollectionId: string }>),
      this.prismaService.userItem.groupBy({
        by: ['ItemId'],
        where: { UserId: actorId, ItemId: { in: itemIds } },
        _count: { _all: true },
      }),
    ]);

    const itemById = new Map(items.map((i) => [i.id, i]));
    const userCollectionById = new Map(userCollections.map((uc) => [uc.Id, uc]));
    const counterByItem = new Map<string, number>();
    for (const row of existingCounts) {
      counterByItem.set(row.ItemId as string, Number(row._count?._all || 0));
    }

    // Validate up front so the transaction has no surprises.
    for (const entry of entries) {
      const item = itemById.get(entry.ItemId);
      if (!item) throw new NotFoundException(`Item with id ${entry.ItemId} not found`);
      if (entry.UserCollectionId) {
        const uc = userCollectionById.get(entry.UserCollectionId);
        if (!uc) {
          throw new BadRequestException(`UserCollectionId ${entry.UserCollectionId} is invalid for this actor`);
        }
        if (String(uc.CollectionId) !== String((item as any).collectionId || '')) {
          throw new BadRequestException('UserCollectionId does not belong to the same collection as ItemId');
        }
      }
    }

    // Build all `userItem.create` rows, assigning sequential `copia N` nicknames.
    type RowData = {
      UserId: string;
      ItemId: string;
      UserCollectionId?: string;
      Status: string;
      AcquisitionType: string;
      Condition: string;
      Currency: string;
      Nickname: string;
    };
    const rows: RowData[] = [];
    const copiesByItemId: Record<string, number> = {};
    for (const entry of entries) {
      let counter = counterByItem.get(entry.ItemId) || 0;
      for (let i = 0; i < entry.Count; i++) {
        counter += 1;
        const nickname = this.normalizeNickname(`copia ${counter}`) || `copia ${counter}`;
        rows.push({
          UserId: actorId,
          ItemId: entry.ItemId,
          UserCollectionId: entry.UserCollectionId,
          Status: entry.Status || 'Active',
          AcquisitionType: entry.AcquisitionType || 'ManualEntry',
          Condition: entry.Condition || 'NearMint',
          Currency: 'USD',
          Nickname: nickname,
        });
      }
      counterByItem.set(entry.ItemId, counter);
      copiesByItemId[entry.ItemId] = counter;
    }

    if (rows.length === 0) return { Created: 0, CopiesByItemId: copiesByItemId };

    // Single transaction: prisma.createMany skips returning rows but is dramatically
    // faster than N round trips and keeps the operation atomic.
    await this.prismaService.userItem.createMany({ data: rows as any });

    // Fire-and-forget catalog stats refresh per distinct item.
    for (const itemId of itemIds) {
      void this.catalogStats.recalculateOnItemEntry(itemId);
    }

    this.logger.log(`bulkCreate user=${actorId} items=${itemIds.length} copies=${rows.length}`);

    return { Created: rows.length, CopiesByItemId: copiesByItemId };
  }

  async findById(id: string): Promise<UserItemResponseDto> {
    // OPTIMIZATION: Split massive eager loading into separate queries
    // Original query included 6+ nested relations causing N+1 databases queries
    const userItem = await this.prismaService.userItem.findUnique({
      where: { Id: id },
      include: {
        // Only fetch the direct relations, not their sub-relations
        inventoryImages: {
          take: 50, // CRITICAL: Limit to first 50 images to prevent 10K+ record fetches
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
    });

    if (!userItem) {
      throw new NotFoundException(`UserItem with id ${id} not found`);
    }

    // Fetch item and userCollection in parallel (2 queries instead of N+1)
    const [item, userCollection] = await Promise.all([
      this.prismaService.item.findUnique({
        where: { id: userItem.ItemId || '' },
        include: {
          collection: {
            include: { publisher: true, collectionType: true, collectionTag: true },
          },
        },
      }),
      userItem.UserCollectionId
        ? this.prismaService.userCollection.findUnique({
            where: { Id: userItem.UserCollectionId },
            include: {
              collection: {
                include: { publisher: true, collectionType: true, collectionTag: true },
              },
            },
          })
        : null,
    ]);

    // Augment the userItem with fetched relations before mapping
    const augmentedUserItem = {
      ...userItem,
      item: item || undefined,
      userCollection: userCollection || undefined,
    };

    return this.mapToExpandedResponse(augmentedUserItem) as any;
  }

  async findByUserAndItem(
    userId: string,
    itemId: string,
  ): Promise<UserItemResponseDto> {
    const userItem = await this.prismaService.userItem.findFirst({
      where: {
        UserId: userId,
        ItemId: itemId,
      },
      orderBy: { CreatedAt: 'desc' },
    });

    if (!userItem) {
      throw new NotFoundException(
        `UserItem not found for user ${userId} and item ${itemId}`,
      );
    }

    return this.mapToResponse(userItem);
  }

  async findByUser(
    userId: string,
    status?: OwnershipStatus,
    condition?: ItemCondition,
    acquisitionType?: AcquisitionType,
    options?: {
      page?: number;
      limit?: number;
      userCollectionId?: string;
      collectionId?: string;
    },
  ): Promise<UserItemResponseDto[]> {
    const page = options?.page && options.page > 0 ? options.page : undefined;
    const limit = options?.limit && options.limit > 0 ? options.limit : undefined;

    // OPTIMIZATION: Reduce eager loading depth, add image pagination
    const userItems = await this.prismaService.userItem.findMany({
      where: {
        UserId: userId,
        ...(status && { Status: status }),
        ...(condition && { Condition: condition }),
        ...(acquisitionType && { AcquisitionType: acquisitionType }),
        ...(options?.userCollectionId && { UserCollectionId: options.userCollectionId }),
        ...(options?.collectionId && {
          item: { collectionId: options.collectionId },
        }),
      },
      include: {
        // Light-weight includes: skip deep nesting for paginated list queries
        item: {
          include: {
            collection: true, // Don't nest publisher/type/tag for list view
          },
        },
        userCollection: {
          include: {
            collection: true, // Don't nest publisher/type/tag for list view
          },
        },
        inventoryImages: {
          take: 10, // CRITICAL: Limit images in list view (paginated fetch available)
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
      ...(limit ? { take: limit } : {}),
      ...(limit && page ? { skip: (page - 1) * limit } : {}),
      orderBy: { CreatedAt: 'desc' },
    });

    // If publisher/type/tag details are needed, fetch separately (rare case)
    // For now, return mapped items with lighter data
    return userItems.map((ui: any) => this.mapToExpandedResponse(ui));
  }

  /**
   * Mobile-optimized thin marketplace endpoint.
   * Returns only the fields mobile needs for listing cards/items for sale/trade.
   */
  async findMarketplace(options?: { page?: number; limit?: number; status?: string }) {
    const page = options?.page && options.page > 0 ? options.page : 1;
    const limit = Math.min(options?.limit && options.limit > 0 ? options.limit : 20, 100);
    const skip = (page - 1) * limit;

    const allowedStatuses: Array<OwnershipStatus> = [
      OwnershipStatus.ForSale,
      OwnershipStatus.ForTrade,
      OwnershipStatus.ForAuction,
    ];
    const statusFilter: Array<OwnershipStatus> =
      options?.status && allowedStatuses.includes(options.status as OwnershipStatus)
        ? [options.status as OwnershipStatus]
        : allowedStatuses;

    const [rows, total] = await this.prismaService.$transaction([
      this.prismaService.userItem.findMany({
        where: { Status: { in: statusFilter } },
        skip,
        take: limit,
        orderBy: { ListedAt: 'desc' },
        select: {
          Id: true,
          UserId: true,
          ItemId: true,
          UserCollectionId: true,
          Status: true,
          Condition: true,
          CurrentEstimatedValue: true,
          Currency: true,
          ListedAt: true,
          inventoryImages: {
            take: 1,
            where: { IsPrimary: true },
            select: { Url: true, ThumbnailUrl: true },
            orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }],
          },
        },
      }),
      this.prismaService.userItem.count({ where: { Status: { in: statusFilter } } }),
    ]);

    return { data: rows, total, page, limit };
  }

  async update(id: string, dto: UpdateUserItemDto, requestingActorId?: string): Promise<UserItemResponseDto> {
    // Verify exists first
    const existing = await this.findById(id);

    // SECURITY: ownership check — prevent IDOR (any authed actor modifying another actor's item)
    if (requestingActorId && String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user item');
    }

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item is in Trading state and cannot be modified');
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

    await this.prismaService.userItem.update({
      where: { Id: id },
      data: updateData,
    });

    await this.syncInventoryImages(id, dto);

    const userItem = await this.prismaService.userItem.findUnique({
      where: { Id: id },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
    });

    await this.notifyTrackerIfMarketActivation(existing as any, userItem as any);
  // Recalculate market prices + rarity for the affected item (fire-and-forget)
    void this.catalogStats.recalculateOnItemEntry((existing as any).ItemId);
  return this.mapToExpandedResponse(userItem);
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
            assetType: 'USER_ITEM',
            assetRecordId: updated.Id,
            ownerActorId: updated.UserId,
            marketStatus: updated.Status,
            targetType: 'item',
            targetId: updated.ItemId,
            price: updated.CurrentEstimatedValue ? Number(updated.CurrentEstimatedValue) : updated.PricePaid ? Number(updated.PricePaid) : undefined,
            currency: updated.Currency || 'USD',
          }),
          timeoutMs: 90_000, // Render cold-start safe (~60s wake + buffer)
          serviceName: 'trading-api',
        },
      );

      if (!response.ok) {
        this.logger.warn(`Wishlist tracker trigger failed for userItem ${updated.Id}: ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(`Wishlist tracker trigger error for userItem ${updated.Id}: ${String(error)}`);
    }
  }

  async delete(id: string, requestingActorId?: string): Promise<void> {
    // Verify exists first
    const existing = await this.findById(id);

    // SECURITY: ownership check — prevent IDOR
    if (requestingActorId && String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user item');
    }

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item is in Trading state and cannot be deleted');
    }

    await this.prismaService.userItem.delete({
      where: { Id: id },
    });
  }

  async findByStatus(status: OwnershipStatus): Promise<UserItemResponseDto[]> {
    const userItems = await this.prismaService.userItem.findMany({
      where: { Status: status },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItems.map((ui) => this.mapToResponse(ui));
  }

  async findByCondition(condition: ItemCondition): Promise<UserItemResponseDto[]> {
    const userItems = await this.prismaService.userItem.findMany({
      where: { Condition: condition },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItems.map((ui) => this.mapToResponse(ui));
  }

  async findByAcquisitionType(
    acquisitionType: AcquisitionType,
  ): Promise<UserItemResponseDto[]> {
    const userItems = await this.prismaService.userItem.findMany({
      where: { AcquisitionType: acquisitionType },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItems.map((ui) => this.mapToResponse(ui));
  }

  async getUserItemStats(userId: string): Promise<any> {
    const items = await this.prismaService.userItem.findMany({
      where: { UserId: userId },
    });

    const stats = {
      totalItems: items.length,
      byStatus: {} as Record<string, number>,
      byCondition: {} as Record<string, number>,
      byAcquisitionType: {} as Record<string, number>,
      totalInvested: 0,
      totalEstimatedValue: 0,
    };

    for (const item of items) {
      stats.byStatus[item.Status] = (stats.byStatus[item.Status] || 0) + 1;
      stats.byCondition[item.Condition] =
        (stats.byCondition[item.Condition] || 0) + 1;
      stats.byAcquisitionType[item.AcquisitionType] =
        (stats.byAcquisitionType[item.AcquisitionType] || 0) + 1;

      if (item.PricePaid) {
        stats.totalInvested += Number(item.PricePaid);
      }
      if (item.CurrentEstimatedValue) {
        stats.totalEstimatedValue += Number(item.CurrentEstimatedValue);
      }
    }

    return stats;
  }

  async findByItemAndUser(itemId: string, userId: string): Promise<UserItemResponseDto[]> {
    // OPTIMIZATION: Reduce eager loading depth, add image pagination
    const userItems = await this.prismaService.userItem.findMany({
      where: { ItemId: itemId, UserId: userId },
      include: {
        item: {
          include: {
            collection: true, // Don't nest publisher/type/tag for list view
          },
        },
        userCollection: {
          include: {
            collection: true, // Don't nest publisher/type/tag for list view
          },
        },
        inventoryImages: {
          take: 10, // CRITICAL: Limit images in list view
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItems.map((ui: any) => this.mapToExpandedResponse(ui));
  }

  /**
   * Obtener items de una colección CON todos los datos del usuario pre-empaquetados
   * Devuelve items agrupados, filtrados y con conteos precalculados
   */
  async getCollectionItemsWithUserData(
    userId: string,
    collectionId: string,
    userCollectionId?: string,
  ): Promise<any> {
    // Obtener items del template de la colección
    const templateItems = await this.prismaService.item.findMany({
      where: { collectionId },
      include: {
        collection: {
          include: { publisher: true, collectionType: true, collectionTag: true },
        },
        versions: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { number: 'asc' },
    });

    const candidateUserCollections = await this.prismaService.userCollection.findMany({
      where: {
        UserId: userId,
        CollectionId: collectionId,
      },
      select: {
        Id: true,
      },
    });
    const candidateUserCollectionIds = candidateUserCollections.map((row) => row.Id);

    // Obtener items del usuario filtrados por colección
    const userItems = await this.prismaService.userItem.findMany({
      where: {
        UserId: userId,
        item: { collectionId },
        ...(userCollectionId
          ? {
              OR: [
                { UserCollectionId: userCollectionId },
                {
                  AND: [
                    { Status: 'New' },
                    {
                      OR: [
                        { UserCollectionId: null },
                        ...(candidateUserCollectionIds.length
                          ? [{ UserCollectionId: { notIn: candidateUserCollectionIds } }]
                          : []),
                      ],
                    },
                  ],
                },
              ],
            }
          : {}),
      },
      include: {
        item: {
          include: {
            collection: {
              include: { publisher: true, collectionType: true, collectionTag: true },
            },
            versions: {
              orderBy: { createdAt: 'desc' },
            },
          },
        },
        userCollection: {
          include: {
            collection: {
              include: { publisher: true, collectionType: true, collectionTag: true },
            },
          },
        },
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    // Agrupar items del usuario por itemId
    const userItemsByItemId = new Map<string, typeof userItems>();
    userItems.forEach((userItem) => {
      const itemId = userItem.ItemId;
      if (!userItemsByItemId.has(itemId)) {
        userItemsByItemId.set(itemId, []);
      }
      userItemsByItemId.get(itemId)!.push(userItem);
    });

    // Mapear items template con datos del usuario
    const enrichedItems = templateItems.map((templateItem) => {
      const itemId = templateItem.id;
      const copies = userItemsByItemId.get(itemId) || [];

      const ownedCopies = copies.filter((c) => String(c.Status) !== 'InWishlist');
      const wishlistCopies = copies.filter((c) => String(c.Status) === 'InWishlist');
      const newOwnedCopies = ownedCopies.filter((c) => String(c.Status) === 'New');
      const displayCopies = ownedCopies.length > 0 ? ownedCopies : wishlistCopies;
      const totalOwnedQuantity = ownedCopies.length;
      const totalWishlistQuantity = wishlistCopies.length;

      const normalizedTemplateItem = {
        Id: templateItem.id,
        Number: templateItem.number,
        Name: templateItem.name,
        ImageUrl: templateItem.imageUrl || null,
        Description: templateItem.description,
        Rarity: templateItem.rarity,
        CollectionId: templateItem.collectionId,
        CollectionName: templateItem.collection?.name || null,
        PublisherName: templateItem.collection?.publisher?.name || null,
        Collection: templateItem.collection
          ? {
              Id: templateItem.collection.id,
              Name: templateItem.collection.name,
              Slug: templateItem.collection.slug,
              PublisherName: templateItem.collection?.publisher?.name || null,
              CollectionTagName: templateItem.collection?.collectionTag?.name || null,
              TagName: templateItem.collection?.collectionTag?.name || null,
              CollectionTag: templateItem.collection?.collectionTag
                ? {
                    Name: templateItem.collection.collectionTag.name,
                  }
                : undefined,
            }
          : undefined,
      };

      return {
        TemplateItem: normalizedTemplateItem,
        OwnedCopies: ownedCopies.map((c) => this.mapToExpandedResponse(c)),
        WishlistCopies: wishlistCopies.map((c) => this.mapToExpandedResponse(c)),
        DisplayCopies: displayCopies.map((c) => this.mapToExpandedResponse(c)),
        CopiesCount: displayCopies.length,
        TotalOwnedQuantity: totalOwnedQuantity,
        TotalWishlistQuantity: totalWishlistQuantity,
        TotalQuantity: totalOwnedQuantity + totalWishlistQuantity,
        HasOwned: ownedCopies.length > 0,
        HasWishlist: wishlistCopies.length > 0,
        HasNewOwned: newOwnedCopies.length > 0,
        NewOwnedQuantity: newOwnedCopies.length,
      };
    });

    return {
      CollectionId: collectionId,
      UserCollectionId: userCollectionId,
      Items: enrichedItems,
      TotalItems: enrichedItems.length,
      TotalWithOwnedCopies: enrichedItems.filter((i) => i.HasOwned).length,
      TotalInWishlist: enrichedItems.filter((i) => i.HasWishlist).length,
    };
  }

  private mapToResponse(userItem: any): UserItemResponseDto {
    return {
      Id: userItem.Id,
      UserId: userItem.UserId,
      ItemId: userItem.ItemId,
      UserCollectionId: userItem.UserCollectionId,
      Status: userItem.Status,
      AcquisitionType: userItem.AcquisitionType,
      Condition: userItem.Condition,
      PricePaid: userItem.PricePaid ? Number(userItem.PricePaid) : undefined,
      Currency: userItem.Currency,
      CurrentEstimatedValue: userItem.CurrentEstimatedValue
        ? Number(userItem.CurrentEstimatedValue)
        : undefined,
      Location: userItem.Location,
      StorageReference: userItem.StorageReference,
      Nickname: userItem.Nickname,
      Notes: userItem.Notes,
      SpecialCharacteristics: userItem.SpecialCharacteristics,
      CreatedAt: userItem.CreatedAt,
      UpdatedAt: userItem.UpdatedAt,
      CreatedBy: userItem.CreatedBy,
      SourceTransactionId: userItem.SourceTransactionId,
    };
  }

  private mapToExpandedResponse(userItem: any): any {
    const base = attachInventoryImages({
      ...(this.mapToResponse(userItem) as any),
      inventoryImages: userItem?.inventoryImages,
    }) as any;
    const item = userItem?.item;
    const collection = item?.collection;
    const metadata = item?.metadata && typeof item.metadata === 'object' ? item.metadata : null;
    const metadataPublisher =
      (metadata?.publisherName as string | undefined) ||
      (metadata?.publisher as string | undefined) ||
      (metadata?.publisher_name as string | undefined);
    const itemPublisherName =
      metadataPublisher || item?.publisherName || collection?.publisher?.name || userItem?.publisherName || null;
    const tagName =
      collection?.collectionTag?.name || collection?.collectionTagName || collection?.tagName || item?.tagName || null;
    const collectionName = collection?.name || item?.collectionName || null;

    const normalizedItem = item
      ? {
          Id: item.id,
          Number: item.number,
          Name: item.name,
          ImageUrl: item.imageUrl || null,
          Description: item.description,
          Rarity: item.rarity,
          CollectionId: item.collectionId,
          CollectionName: collectionName,
          PublisherName: itemPublisherName,
          Collection: collection
            ? {
                Id: collection.id,
                Name: collection.name,
                Slug: collection.slug,
                PublisherName: collection?.publisher?.name || null,
                CollectionTagName: tagName,
                TagName: tagName,
                CollectionTag: collection?.collectionTag
                  ? {
                      Name: collection.collectionTag.name,
                    }
                  : undefined,
              }
            : undefined,
        }
      : undefined;

    return {
      ...base,
      Item: normalizedItem,
      UserCollection: userItem?.userCollection,
      CollectionName: collectionName,
      TagName: tagName,
      CollectionTagName: tagName,
      PublisherName: itemPublisherName,
      ItemPublisherName: itemPublisherName,
    };
  }

  private async syncInventoryImages(userItemId: string, input: any): Promise<void> {
    if (!hasInventoryImageMutation(input)) return;

    const images = buildInventoryImagesPayload(input);
    await this.prismaService.userItemImage.deleteMany({ where: { UserItemId: userItemId } });

    if (!images.length) {
      return;
    }

    await this.prismaService.userItemImage.createMany({
      data: images.map((image) => ({
        UserItemId: userItemId,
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
}
