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
import { fetchWithTimeout, withColdStartRetry } from '@collexionis/lib/utils';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../catalog-stats.service';
import { attachInventoryImages, buildInventoryImagesPayload, hasInventoryImageMutation } from '../inventory-image.util';
import { PrismaService } from '../prisma.service';

const TRADING_API_URL = process.env.TRADING_API_URL || 'http://localhost:3008';
const BILLING_API_URL = process.env.BILLING_API_URL || 'http://localhost:3013';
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

  private assertUserCollectionIngressUnlocked(acquisitionType?: string | null): void {
    const normalized = String(acquisitionType || '').trim();
    if (!normalized || normalized === 'None') {
      throw new ForbiddenException(
        'Collection acquisition type must be selected before adding items',
      );
    }
  }

  private assertBundledWithCollectionWriteAllowed(input: {
    requestedAcquisitionType?: string | null;
    userCollectionId?: string | null;
    userCollectionAcquisitionType?: string | null;
  }): void {
    const requested = String(input.requestedAcquisitionType || '').trim();
    if (requested !== 'BundledWithCollection') return;

    if (!String(input.userCollectionId || '').trim()) {
      throw new ForbiddenException('BundledWithCollection requires a valid UserCollectionId');
    }

    const collectionAcquisitionType = String(input.userCollectionAcquisitionType || '').trim();
    this.assertUserCollectionIngressUnlocked(collectionAcquisitionType);
  }

  private resolvePublicationPriceCop(args: {
    existingCurrency?: string | null;
    dtoCurrency?: unknown;
    existingEstimated?: unknown;
    dtoEstimated?: unknown;
    existingPricePaid?: unknown;
    dtoPricePaid?: unknown;
  }): number {
    const currency = String(args.dtoCurrency ?? args.existingCurrency ?? '').trim().toUpperCase();
    if (currency && currency !== 'COP') return 0;

    const estimated = Number(args.dtoEstimated ?? args.existingEstimated);
    if (Number.isFinite(estimated) && estimated > 0) return Math.round(estimated);

    const paid = Number(args.dtoPricePaid ?? args.existingPricePaid);
    if (Number.isFinite(paid) && paid > 0) return Math.round(paid);

    return 0;
  }

  private async chargePublicationFeeOrThrow(params: {
    authUserId: string;
    listingRef: string;
    listingType: 'ForSale' | 'ForAuction';
    priceCop: number;
  }): Promise<void> {
    const response = await withColdStartRetry(
      async () => {
        const res = await fetchWithTimeout(
          `${BILLING_API_URL}/api/economy/marketplace/publication-fee`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(SYSTEM_API_KEY ? { 'x-system-api-key': SYSTEM_API_KEY } : {}),
            },
            body: JSON.stringify({
              authUserId: params.authUserId,
              listingRef: params.listingRef,
              listingType: params.listingType,
              priceCop: params.priceCop,
            }),
            timeoutMs: 60_000,
            serviceName: 'billing-api',
          },
        );

        if (!res.ok && (res.status >= 500 || res.status === 408 || res.status === 425 || res.status === 429)) {
          throw new Error(`publication-fee-status-${res.status}`);
        }
        return res;
      },
      { attempts: 3, baseDelayMs: 2_000, maxDelayMs: 8_000, label: 'inventory.publication-fee' },
    );

    if (!response.ok) {
      let detail = '';
      try {
        detail = await response.text();
      } catch {
        detail = '';
      }
      throw new BadRequestException(
        detail || 'No fue posible cobrar la tarifa de publicación. Verifica tu saldo de créditos.',
      );
    }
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

    if (dto.ItemVersionId) {
      const itemVersion = await this.prismaService.itemVersion.findUnique({
        where: { id: dto.ItemVersionId },
        select: { id: true, itemId: true },
      });
      if (!itemVersion) {
        throw new BadRequestException(`ItemVersion ${dto.ItemVersionId} not found`);
      }
      if (String(itemVersion.itemId) !== String(dto.ItemId)) {
        throw new BadRequestException('ItemVersionId does not belong to ItemId');
      }
    }

    let targetUserCollectionAcquisitionType: string | null = null;
    if (dto.UserCollectionId) {
      const targetUserCollection = await this.prismaService.userCollection.findFirst({
        where: {
          Id: dto.UserCollectionId,
          UserId: dto.UserId,
        },
        select: {
          Id: true,
          CollectionId: true,
          AcquisitionType: true,
        },
      });

      if (!targetUserCollection) {
        throw new BadRequestException('Target userCollectionId is invalid for this actor');
      }

      if (String(targetUserCollection.CollectionId) !== String((item as any).collectionId || '')) {
        throw new BadRequestException('Target userCollectionId does not belong to the same collection as itemId');
      }

      this.assertUserCollectionIngressUnlocked((targetUserCollection as any).AcquisitionType);
      targetUserCollectionAcquisitionType = String((targetUserCollection as any).AcquisitionType || '');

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
        if (dto.UserCollectionId) {
          void this.catalogStats.recalculateUserCollectionTotals(dto.UserCollectionId);
        }

        if (options?.lite) {
          return this.mapToExpandedResponse(reassigned) as any;
        }

        return this.findById(reassigned.Id);
      }
    }

    this.assertBundledWithCollectionWriteAllowed({
      requestedAcquisitionType: dto.AcquisitionType,
      userCollectionId: dto.UserCollectionId,
      userCollectionAcquisitionType: targetUserCollectionAcquisitionType,
    });

    // Permitir múltiples entradas del mismo elemento (el usuario puede tener varias copias)
    const defaultNickname = this.normalizeNickname(`copia ${existingCount + 1}`) || `copia ${existingCount + 1}`;
    const numericPricePaid = dto.PricePaid != null ? Number(dto.PricePaid) : null;
    const hasExplicitEstimated = dto.CurrentEstimatedValue != null;
    const inferredEstimated = !hasExplicitEstimated && numericPricePaid != null && Number.isFinite(numericPricePaid) && numericPricePaid > 0
      ? Number(dto.PricePaid)
      : dto.CurrentEstimatedValue;

    const userItem = await this.prismaService.userItem.create({
      data: {
        UserId: dto.UserId,
        ItemId: dto.ItemId,
        ItemVersionId: dto.ItemVersionId || null,
        UserCollectionId: dto.UserCollectionId,
        Status: dto.Status || 'Active',
        AcquisitionType: dto.AcquisitionType || 'ManualEntry',
        Condition: dto.Condition || 'NearMint',
        PricePaid: dto.PricePaid,
        Currency: dto.Currency || 'USD',
        CurrentEstimatedValue: inferredEstimated,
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
    if (dto.UserCollectionId) {
      void this.catalogStats.recalculateUserCollectionTotals(dto.UserCollectionId);
    }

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
    const normalized = new Map<string, { ItemId: string; ItemVersionId?: string; UserCollectionId?: string; Count: number; Status?: OwnershipStatus; Condition?: ItemCondition; AcquisitionType?: AcquisitionType; Currency?: string }>();
    let totalRequested = 0;
    for (const entry of dto.Entries) {
      if (!entry?.ItemId) continue;
      const count = Math.min(Math.max(1, Number(entry.Count) || 1), MAX_COPIES_PER_ENTRY);
      const key = `${entry.ItemId}::${entry.ItemVersionId || ''}::${entry.UserCollectionId || ''}`;
      const existing = normalized.get(key);
      if (existing) {
        existing.Count = Math.min(existing.Count + count, MAX_COPIES_PER_ENTRY);
      } else {
        normalized.set(key, {
          ItemId: entry.ItemId,
          ItemVersionId: entry.ItemVersionId,
          UserCollectionId: entry.UserCollectionId,
          Count: count,
          Status: entry.Status,
          Condition: entry.Condition,
          AcquisitionType: entry.AcquisitionType,
          Currency: entry.Currency,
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
            select: { Id: true, CollectionId: true, AcquisitionType: true },
          })
        : Promise.resolve([] as Array<{ Id: string; CollectionId: string; AcquisitionType: string }>),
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
    const versionIds = Array.from(new Set(entries.map((e) => e.ItemVersionId).filter((v): v is string => !!v)));
    const itemVersions = versionIds.length
      ? await this.prismaService.itemVersion.findMany({
          where: { id: { in: versionIds } },
          select: { id: true, itemId: true },
        })
      : [];
    const itemVersionById = new Map(itemVersions.map((v) => [v.id, v]));

    for (const entry of entries) {
      const item = itemById.get(entry.ItemId);
      if (!item) throw new NotFoundException(`Item with id ${entry.ItemId} not found`);
      if (entry.ItemVersionId) {
        const iv = itemVersionById.get(entry.ItemVersionId);
        if (!iv) throw new BadRequestException(`ItemVersion ${entry.ItemVersionId} not found`);
        if (String(iv.itemId) !== String(entry.ItemId)) {
          throw new BadRequestException('ItemVersionId does not belong to ItemId');
        }
      }
      if (entry.UserCollectionId) {
        const uc = userCollectionById.get(entry.UserCollectionId);
        if (!uc) {
          throw new BadRequestException(`UserCollectionId ${entry.UserCollectionId} is invalid for this actor`);
        }
        if (String(uc.CollectionId) !== String((item as any).collectionId || '')) {
          throw new BadRequestException('UserCollectionId does not belong to the same collection as ItemId');
        }
        this.assertUserCollectionIngressUnlocked((uc as any).AcquisitionType);
        this.assertBundledWithCollectionWriteAllowed({
          requestedAcquisitionType: entry.AcquisitionType as any,
          userCollectionId: entry.UserCollectionId,
          userCollectionAcquisitionType: String((uc as any).AcquisitionType || ''),
        });
      } else {
        this.assertBundledWithCollectionWriteAllowed({
          requestedAcquisitionType: entry.AcquisitionType as any,
          userCollectionId: null,
          userCollectionAcquisitionType: null,
        });
      }
    }

    // Build all `userItem.create` rows, assigning sequential `copia N` nicknames.
    type RowData = {
      UserId: string;
      ItemId: string;
      ItemVersionId?: string | null;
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
          ItemVersionId: entry.ItemVersionId || null,
          UserCollectionId: entry.UserCollectionId,
          Status: entry.Status || 'Active',
          AcquisitionType: entry.AcquisitionType || 'ManualEntry',
          Condition: entry.Condition || 'NearMint',
          Currency: String(entry.Currency || '').trim().toUpperCase() || 'USD',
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
    // Recompute per-userCollection rollups so the inspector reflects the bulk add.
    const distinctUserCollectionIds = new Set<string>(
      Array.from(normalized.values()).map((e) => e.UserCollectionId || '').filter(Boolean),
    );
    for (const userCollectionId of distinctUserCollectionIds) {
      void this.catalogStats.recalculateUserCollectionTotals(userCollectionId);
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
      itemId?: string;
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
        ...(options?.itemId && { ItemId: options.itemId }),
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
    const marketStatusesGate = new Set(['ForSale', 'ForTrade', 'ForAuction']);
    if (marketStatusesGate.has(String(nextStatus || ''))) {
      const nextEstimatedValue = getField<unknown>('CurrentEstimatedValue', 'currentEstimatedValue');
      const nextPricePaid = getField<unknown>('PricePaid', 'pricePaid');
      const nextCurrency = getField<unknown>('Currency', 'currency');
      const nextLocation = getField<unknown>('Location', 'location');
      const nextCondition = getField<unknown>('Condition', 'condition');
      const nextAcquisitionType = getField<unknown>('AcquisitionType', 'acquisitionType');

      const condition = nextCondition !== undefined ? String(nextCondition) : String(existing.Condition || '');
      const acquisitionType = nextAcquisitionType !== undefined ? String(nextAcquisitionType) : String(existing.AcquisitionType || '');
      const currency = nextCurrency !== undefined ? String(nextCurrency).trim() : String(existing.Currency || '').trim();
      const location = nextLocation !== undefined ? String(nextLocation || '').trim() : String(existing.Location || '').trim();
      const estimatedValue = Number(nextEstimatedValue !== undefined ? nextEstimatedValue : existing.CurrentEstimatedValue);
      const pricePaid = Number(nextPricePaid !== undefined ? nextPricePaid : existing.PricePaid);

      // Image presence: check inventoryImages relation count.
      const imageCount = await this.prismaService.userItemImage.count({ where: { UserItemId: id } });

      const missing: string[] = [];
      if (!condition) missing.push('Condition');
      if (!acquisitionType) missing.push('AcquisitionType');
      if (!(Number.isFinite(pricePaid) && pricePaid > 0)) missing.push('PricePaid');
      if (!(Number.isFinite(estimatedValue) && estimatedValue > 0)) missing.push('CurrentEstimatedValue');
      if (!currency) missing.push('Currency');
      if (!location) missing.push('Location');
      if (imageCount === 0) missing.push('InventoryImage');

      if (missing.length > 0) {
        throw new BadRequestException(
          `Cannot list as ${nextStatus}: missing required fields → ${missing.join(', ')}`,
        );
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
    const updateItemVersionId = getField<unknown>('ItemVersionId', 'itemVersionId');
    const updateUserCollectionId = getField<unknown>('UserCollectionId', 'userCollectionId');

    const existingAcquisitionType = String(existing.AcquisitionType || '').trim();
    const nextAcquisitionType = updateAcquisitionType !== undefined
      ? String(updateAcquisitionType || '').trim()
      : undefined;
    if (nextAcquisitionType === 'BundledWithCollection') {
      throw new ForbiddenException('BundledWithCollection is system-managed and cannot be set manually');
    }
    if (
      existingAcquisitionType === 'BundledWithCollection' &&
      nextAcquisitionType !== undefined &&
      nextAcquisitionType !== existingAcquisitionType
    ) {
      throw new ForbiddenException('AcquisitionType is locked for bundled items');
    }
    if (existingAcquisitionType === 'BundledWithCollection' && updatePricePaid !== undefined) {
      throw new ForbiddenException('PricePaid is system-managed for bundled items');
    }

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
    if (updateItemVersionId !== undefined) {
      const nextVersionId = updateItemVersionId === null || updateItemVersionId === '' ? null : String(updateItemVersionId);
      if (nextVersionId) {
        const itemVersion = await this.prismaService.itemVersion.findUnique({
          where: { id: nextVersionId },
          select: { id: true, itemId: true },
        });
        if (!itemVersion) {
          throw new BadRequestException(`ItemVersion ${nextVersionId} not found`);
        }
        if (String(itemVersion.itemId) !== String((existing as any).ItemId)) {
          throw new BadRequestException('ItemVersionId does not belong to this UserItem');
        }
      }
      updateData.ItemVersionId = nextVersionId;
    }

    if (updateUserCollectionId !== undefined) {
      const nextUcId = updateUserCollectionId === null || updateUserCollectionId === ''
        ? null
        : String(updateUserCollectionId);
      if (nextUcId) {
        // Ownership + template consistency: the target UserCollection must
        // belong to the same user AND wrap the same Collection as the item's
        // template. This is what activates a floating NEW copy into a specific
        // UserCollection of the same template.
        const targetUc = await this.prismaService.userCollection.findUnique({
          where: { Id: nextUcId },
          select: { Id: true, UserId: true, CollectionId: true },
        });
        if (!targetUc) {
          throw new BadRequestException(`UserCollection ${nextUcId} not found`);
        }
        if (String(targetUc.UserId) !== String((existing as any).UserId)) {
          throw new ForbiddenException('UserCollection does not belong to this user');
        }
        const item = await this.prismaService.item.findUnique({
          where: { id: String((existing as any).ItemId) },
          select: { collectionId: true },
        });
        if (!item || String(item.collectionId) !== String(targetUc.CollectionId)) {
          throw new BadRequestException('UserCollection wraps a different template Collection');
        }
      }
      updateData.UserCollectionId = nextUcId;
    }

    // Keep a sane default: when only PricePaid is provided and the item still
    // has no positive estimate, mirror PricePaid into CurrentEstimatedValue.
    const explicitEstimatedProvided = updateCurrentEstimatedValue !== undefined;
    const incomingPricePaid = updatePricePaid !== undefined
      ? Number(updatePricePaid)
      : Number((existing as any).PricePaid);
    const existingEstimated = Number((existing as any).CurrentEstimatedValue);
    if (!explicitEstimatedProvided && Number.isFinite(incomingPricePaid) && incomingPricePaid > 0) {
      const alreadyEstimated = Number.isFinite(existingEstimated) && existingEstimated > 0;
      if (!alreadyEstimated) {
        updateData.CurrentEstimatedValue = incomingPricePaid;
      }
    }

    updateData.UpdatedAt = new Date();
    // Stamp ListedAt when first transitioning into a marketplace status
    if (willBeListed && !wasListed) updateData.ListedAt = new Date();
    else if (!willBeListed && wasListed) updateData.ListedAt = null;

    const enteringPaidListing = !wasListed && (nextStatus === 'ForSale' || nextStatus === 'ForAuction');
    if (enteringPaidListing) {
      const priceCop = this.resolvePublicationPriceCop({
        existingCurrency: String((existing as any).Currency || ''),
        dtoCurrency: updateCurrency,
        existingEstimated: (existing as any).CurrentEstimatedValue,
        dtoEstimated: updateCurrentEstimatedValue,
        existingPricePaid: (existing as any).PricePaid,
        dtoPricePaid: updatePricePaid,
      });

      await this.chargePublicationFeeOrThrow({
        authUserId: String((existing as any).UserId),
        listingRef: String(id),
        listingType: nextStatus as 'ForSale' | 'ForAuction',
        priceCop,
      });
    }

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
  // Roll up child economics into the parent UserCollection (if any).
    const parentUserCollectionId = String((userItem as any)?.UserCollectionId || (existing as any)?.UserCollectionId || '');
    if (parentUserCollectionId) {
      void this.catalogStats.recalculateUserCollectionTotals(parentUserCollectionId);
    }
    // If the UserCollection binding changed (NEW copy activated into a sibling
    // UC), also recalc the previous parent so its rollup drops the old copy.
    const previousUserCollectionId = String((existing as any)?.UserCollectionId || '');
    if (previousUserCollectionId && previousUserCollectionId !== parentUserCollectionId) {
      void this.catalogStats.recalculateUserCollectionTotals(previousUserCollectionId);
    }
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
      const response = await withColdStartRetry(
        async () => {
          const res = await fetchWithTimeout(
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
              timeoutMs: 60_000,
              serviceName: 'trading-api',
            },
          );
          if (!res.ok && (res.status >= 500 || res.status === 408 || res.status === 425 || res.status === 429)) {
            throw new Error(`tracker-trigger-status-${res.status}`);
          }
          return res;
        },
        { attempts: 3, baseDelayMs: 2_000, maxDelayMs: 8_000, label: 'inventory.tracker.item->trading' },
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
    // Recompute parent rollups so the inspector reflects the deletion.
    void this.catalogStats.recalculateOnItemEntry(String((existing as any).ItemId));
    const parentUserCollectionId = String((existing as any)?.UserCollectionId || '');
    if (parentUserCollectionId) {
      void this.catalogStats.recalculateUserCollectionTotals(parentUserCollectionId);
    }
  }

  /**
   * Move a single UserItem into another UserCollection that belongs to the
   * same actor and points to the SAME catalog `CollectionId` (template).
   *
   * Cross-template moves are forbidden — moving a sticker from "World Cup
   * 2026" to "World Cup 2030" would corrupt completion stats and pricing.
   */
  async moveToUserCollection(
    userItemId: string,
    targetUserCollectionId: string,
    requestingActorId: string,
  ): Promise<UserItemResponseDto> {
    const existing = await this.prismaService.userItem.findUnique({
      where: { Id: userItemId },
      select: {
        Id: true,
        UserId: true,
        ItemId: true,
        UserCollectionId: true,
        Status: true,
        item: { select: { collectionId: true } },
      },
    });
    if (!existing) throw new NotFoundException(`UserItem ${userItemId} not found`);
    if (String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user item');
    }
    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item is in Trading state and cannot be moved');
    }

    const target = await this.prismaService.userCollection.findUnique({
      where: { Id: targetUserCollectionId },
      select: { Id: true, UserId: true, CollectionId: true, Status: true },
    });
    if (!target) throw new NotFoundException(`Target UserCollection ${targetUserCollectionId} not found`);
    if (String(target.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own the target collection');
    }
    if (String(target.CollectionId) !== String(existing.item?.collectionId || '')) {
      throw new BadRequestException('Target collection must belong to the same catalog template as the item');
    }
    if (String(existing.UserCollectionId || '') === String(targetUserCollectionId)) {
      throw new BadRequestException('Item already belongs to the target collection');
    }

    await this.prismaService.userItem.update({
      where: { Id: userItemId },
      data: { UserCollectionId: targetUserCollectionId },
    });

    if (existing.UserCollectionId) {
      void this.catalogStats.recalculateUserCollectionTotals(String(existing.UserCollectionId));
    }
    void this.catalogStats.recalculateUserCollectionTotals(targetUserCollectionId);

    return this.findById(userItemId);
  }

  /**
   * Gift a single UserItem to another actor (friend or clan member).
   *
   * Recipient MUST already own a `UserCollection` of the same catalog template
   * — otherwise they have no shelf to land the gifted piece. We refuse rather
   * than silently auto-create a collection because that bypasses the
   * recipient's intent and breaks audit trails.
   *
   * Status is reset to `New` on the recipient side so their UI can surface
   * the incoming gift with the existing aura/pulse pattern.
   */
  async giftToActor(
    userItemId: string,
    recipientActorId: string,
    requestingActorId: string,
  ): Promise<{ ok: true; recipientActorId: string; targetUserCollectionId: string }> {
    if (!recipientActorId || String(recipientActorId).trim() === requestingActorId) {
      throw new BadRequestException('Invalid recipient');
    }

    const existing = await this.prismaService.userItem.findUnique({
      where: { Id: userItemId },
      select: {
        Id: true,
        UserId: true,
        ItemId: true,
        Status: true,
        item: { select: { collectionId: true } },
      },
    });
    if (!existing) throw new NotFoundException(`UserItem ${userItemId} not found`);
    if (String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user item');
    }
    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item is in Trading state and cannot be gifted');
    }
    const collectionId = String(existing.item?.collectionId || '');
    if (!collectionId) {
      throw new BadRequestException('Item has no parent collection — cannot gift');
    }

    // Recipient must already own a UC of the same template.
    const recipientUC = await this.prismaService.userCollection.findFirst({
      where: { UserId: recipientActorId, CollectionId: collectionId },
      orderBy: { CreatedAt: 'asc' },
      select: { Id: true },
    });
    if (!recipientUC) {
      throw new BadRequestException(
        'Recipient does not collect this template — cannot gift an item they have no shelf for',
      );
    }

    await this.prismaService.userItem.update({
      where: { Id: userItemId },
      data: {
        UserId: recipientActorId,
        UserCollectionId: recipientUC.Id,
        AcquisitionType: 'Gift',
        Status: 'New',
      },
    });

    void this.catalogStats.recalculateUserCollectionTotals(recipientUC.Id);

    return { ok: true, recipientActorId, targetUserCollectionId: recipientUC.Id };
  }

  /**
   * Patch the per-item purchase price (a.k.a. appraisal). Used by the
   * "appraisal sweep" before listing a UserCollection on the marketplace.
   */
  async setPurchasePrice(
    userItemId: string,
    price: number | null,
    currency: string | undefined,
    requestingActorId: string,
  ): Promise<UserItemResponseDto> {
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      throw new BadRequestException('Invalid price');
    }

    const existing = await this.prismaService.userItem.findUnique({
      where: { Id: userItemId },
      select: { Id: true, UserId: true },
    });
    if (!existing) throw new NotFoundException(`UserItem ${userItemId} not found`);
    if (String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user item');
    }

    await this.prismaService.userItem.update({
      where: { Id: userItemId },
      data: {
        PricePaid: price === null ? null : (price as any),
        ...(currency ? { Currency: currency.trim().slice(0, 3).toUpperCase() } : {}),
      },
    });

    return this.findById(userItemId);
  }

  /**
   * Flag every classified-or-unclassified copy of the given catalog Item as
   * `Unclassified`, so the owner can re-pick the correct ItemVersion.
   *
   * Triggered by the wiki/governance stack when a NEW ItemVersion is approved
   * for an Item that already has UserItems in circulation. The aura/pulse UX
   * pattern in mobile mirrors the `New` status (received-from-other-user) so
   * owners are visually nudged to act.
   *
   * Rules:
   * - Only copies that are NOT classified to a specific ItemVersionId are
   *   re-flagged. Copies already pinned to a version are left alone.
   * - Copies already in `Trading`, `ForSale`, `ForTrade`, `ForAuction`,
   *   `Inactive` or `Pending` states are left alone — those have their own
   *   lifecycle and shouldn't be disrupted.
   * - Idempotent: rows already in `Unclassified` are not touched.
   *
   * @returns Map<userId, count> of affected copies per user (for downstream
   *          notification dispatch).
   */
  async markItemsForReclassification(
    itemId: string,
    actorId?: string,
  ): Promise<Array<{ userId: string; count: number }>> {
    const trimmedItemId = String(itemId || '').trim();
    if (!trimmedItemId) {
      throw new BadRequestException('itemId is required');
    }

    const ELIGIBLE_STATUSES = [OwnershipStatus.Active, OwnershipStatus.New];

    const candidates = await this.prismaService.userItem.findMany({
      where: {
        ItemId: trimmedItemId,
        ItemVersionId: null,
        Status: { in: ELIGIBLE_STATUSES },
      },
      select: { Id: true, UserId: true },
    });

    if (candidates.length === 0) {
      this.logger.log(
        `[reclassification] item=${trimmedItemId} actor=${actorId ?? 'system'} no candidates`,
      );
      return [];
    }

    const updateResult = await this.prismaService.userItem.updateMany({
      where: { Id: { in: candidates.map((c) => c.Id) } },
      data: { Status: OwnershipStatus.Unclassified },
    });

    this.logger.log(
      `[reclassification] item=${trimmedItemId} actor=${actorId ?? 'system'} updated=${updateResult.count}`,
    );

    const counts = new Map<string, number>();
    for (const row of candidates) {
      counts.set(row.UserId, (counts.get(row.UserId) || 0) + 1);
    }

    return Array.from(counts.entries()).map(([userId, count]) => ({ userId, count }));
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

    // Visibility rule for NEW (floating) copies:
    //   A UserItem with Status='New' is shared across all UserCollections of
    //   the same template owned by this user. It MUST appear in every sibling
    //   UC until activated in one — at which point it binds to that UC.
    //   Therefore, when scoping by `userCollectionId`, we include:
    //     - items already bound to this UC (any status), AND
    //     - items with Status='New' regardless of UserCollectionId (null,
    //       this UC, or any sibling UC of the same template).
    // Obtener items del usuario filtrados por colección
    const userItems = await this.prismaService.userItem.findMany({
      where: {
        UserId: userId,
        item: { collectionId },
        ...(userCollectionId
          ? {
              OR: [
                { UserCollectionId: userCollectionId },
                { Status: 'New' },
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
        Year: templateItem.year ?? null,
        Name: templateItem.name,
        Slug: templateItem.slug ?? null,
        ImageUrl: templateItem.imageUrl || null,
        Description: templateItem.description,
        Rarity: templateItem.rarity,
        Subset: templateItem.subset ?? null,
        IsChase: Boolean(templateItem.isChase),
        IsPromo: Boolean(templateItem.isPromo),
        IsError: Boolean(templateItem.isError),
        Versions: Array.isArray(templateItem.versions)
          ? templateItem.versions.map((version: any) => ({
              Id: version.id,
              ItemId: version.itemId,
              Year: version.year ?? null,
              VersionName: version.versionName,
              VersionCode: version.versionCode,
              Slug: version.slug ?? null,
              ColorVariant: version.colorVariant,
              Finish: version.finish,
              NumberingType: version.numberingType ?? null,
              NumberingRange: version.numberingRange,
              SerialNumberRange: version.serialNumberRange,
              AutographDetails: version.autographDetails,
              GradingService: version.gradingService,
              GradeValue: version.gradeValue,
              EstimatedValue: version.estimatedValue,
              Currency: version.currency,
              Description: version.description,
              ImageUrl: version.imageUrl || null,
              Rarity: version.rarity,
              CreatedAt: version.createdAt,
            }))
          : [],
        CollectionId: templateItem.collectionId,
        CollectionName: templateItem.collection?.name || null,
        PublisherName: templateItem.collection?.publisher?.name || null,
        Collection: templateItem.collection
          ? {
              Id: templateItem.collection.id,
              Name: templateItem.collection.name,
              Slug: templateItem.collection.slug,
              Year: templateItem.collection.year,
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
      ItemVersionId: userItem.ItemVersionId ?? null,
      UserCollectionId: userItem.UserCollectionId,
      Status: userItem.Status,
      AcquisitionType: userItem.AcquisitionType,
      Condition: userItem.Condition,
      PricePaid: userItem.PricePaid != null ? Number(userItem.PricePaid) : undefined,
      Currency: userItem.Currency,
      CurrentEstimatedValue:
        userItem.CurrentEstimatedValue != null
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
    const normalizedImages = Array.isArray(base?.inventoryImages)
      ? base.inventoryImages
          .map((img: any) => ({
            url: String(img?.url || '').trim(),
            isPrimary: Boolean(img?.isPrimary),
            altText: img?.altText ?? null,
            visibility: img?.visibility ?? null,
          }))
          .filter((img: any) => img.url)
      : [];
    const toNum = (value: unknown): number | null => {
      if (value === null || value === undefined || value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };
    const toText = (value: unknown): string | null => {
      if (value === null || value === undefined) return null;
      const text = String(value).trim();
      return text.length > 0 ? text : null;
    };
    const toIso = (value: unknown): string | null => {
      if (!value) return null;
      try {
        return new Date(value as any).toISOString();
      } catch {
        return null;
      }
    };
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
          Year: item.year ?? null,
          Name: item.name,
          Slug: item.slug ?? null,
          ImageUrl: item.imageUrl || null,
          Description: item.description,
          Rarity: item.rarity,
          Subset: item.subset ?? null,
          IsChase: Boolean(item.isChase),
          IsPromo: Boolean(item.isPromo),
          IsError: Boolean(item.isError),
          CollectionId: item.collectionId,
          CollectionName: collectionName,
          PublisherName: itemPublisherName,
          // Market stats — denormalized from CatalogStatsService aggregations
          MarketPriceMin: toNum((item as any).marketPriceMin),
          MarketPriceMax: toNum((item as any).marketPriceMax),
          MarketPriceAvg: toNum((item as any).marketPriceAvg),
          MarketPriceMedian: toNum((item as any).marketPriceMedian),
          MarketPriceCount: toNum((item as any).marketPriceCount),
          MarketPriceCurrency: toText((item as any).marketPriceCurrency),
          LastTransactionPrice: toNum((item as any).lastTransactionPrice),
          LastTransactionAt: toIso((item as any).lastTransactionAt),
          LastTransactionCurrency: toText((item as any).lastTransactionCurrency),
          TotalOwners: toNum((item as any).totalOwners),
          TotalListings: toNum((item as any).totalListings),
          TotalCopiesReported: toNum((item as any).totalCopiesReported),
          ListingsForSaleCount: toNum((item as any).listingsForSaleCount),
          ListingsForTradeCount: toNum((item as any).listingsForTradeCount),
          ListingsForAuctionCount: toNum((item as any).listingsForAuctionCount),
          WishlistCount: toNum((item as any).wishlistCount),
          AdvisorTrackedCount: toNum((item as any).advisorTrackedCount),
          ListingsCreatedCount: toNum((item as any).listingsCreatedCount),
          ListingsRemovedCount: toNum((item as any).listingsRemovedCount),
          ClosedListingsCount: toNum((item as any).closedListingsCount),
          TotalListingDurationSeconds: toNum((item as any).totalListingDurationSeconds),
          FirstListingAt: toIso((item as any).firstListingAt),
          LastListingAt: toIso((item as any).lastListingAt),
          FirstDelistAt: toIso((item as any).firstDelistAt),
          LastDelistAt: toIso((item as any).lastDelistAt),
          SalePrice: toNum((item as any).salePrice),
          AuctionMinimum: toNum((item as any).auctionMinimum),
          TotalTransactionsCount: toNum((item as any).totalTransactionsCount),
          TotalVolumeTraded: toNum((item as any).totalVolumeTraded),
          FirstTransactionAt: toIso((item as any).firstTransactionAt),
          RarityScore: toNum((item as any).rarityScore),
          Collection: collection
            ? {
                Id: collection.id,
                Name: collection.name,
                Slug: collection.slug,
                Year: collection.year,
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
      // Keep explicit wire-contract fields for mobile parser/mappers.
      InventoryPrimaryImageUrl: base?.inventoryPrimaryImageUrl || null,
      InventoryImages: normalizedImages,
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

    // Auto-promote first inventory image to wiki Item.imageUrl when the wiki
    // entry has no canonical image yet. This is the "first uploader seeds the
    // catalog" rule. Subsequent edits go through the governance/suggestion flow.
    await this.maybePromoteFirstImageToWiki(userItemId, images);
  }

  /**
   * Mirrors the primary inventory image of this UserItem into the parent
   * `Item.imageUrl` on EVERY primary change. The catalog cover always
   * reflects the latest community-uploaded primary image (collector
   * stewardship of the catalog). Best-effort: failures are logged, not
   * thrown, because the user-facing inventory write must succeed regardless.
   *
   * Note: only mirrors when the image is publicly visible to keep private
   * inventory out of the catalog.
   */
  private async maybePromoteFirstImageToWiki(
    userItemId: string,
    images: ReturnType<typeof buildInventoryImagesPayload>,
  ): Promise<void> {
    try {
      const primary = images.find((img) => img.isPrimary) ?? images[0];
      if (!primary?.url) return;
      if (primary.visibility && primary.visibility !== 'PUBLIC') return;

      const userItem = await this.prismaService.userItem.findUnique({
        where: { Id: userItemId },
        select: { ItemId: true, item: { select: { id: true, imageUrl: true } } },
      });
      const item = userItem?.item;
      if (!item) return;
      if (item.imageUrl === primary.url) return;

      await this.prismaService.item.update({
        where: { id: item.id },
        data: { imageUrl: primary.url },
      });
    } catch (err) {
      // Non-blocking: log only.
      // eslint-disable-next-line no-console
      console.warn(`[inventory] mirror primary image to wiki failed for userItem=${userItemId}: ${String(err)}`);
    }
  }
}
