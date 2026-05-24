import {
    AcquisitionType,
    CreateUserCollectionDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserCollectionDto,
    UserCollectionResponseDto,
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
      { attempts: 3, baseDelayMs: 2_000, maxDelayMs: 8_000, label: 'inventory.publication-fee.collection' },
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

  async create(dto: CreateUserCollectionDto, options?: { lite?: boolean }): Promise<UserCollectionResponseDto> {
    if (!dto.UserId) {
      throw new BadRequestException('Actor id is required');
    }

    if (String(dto.AcquisitionType || '').trim() === 'BundledWithCollection') {
      throw new ForbiddenException('BundledWithCollection is system-managed and cannot be set manually');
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
        AcquisitionType: dto.AcquisitionType || 'None',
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
    const valueSummaryMap = await this.buildValueSummaryByUserCollection(userCollection.UserId, [String(userCollection.Id)]);
    const progress = progressMap.get(String(userCollection.Id));
    const valueSummary = valueSummaryMap.get(String(userCollection.Id));
    const enrichedCollection = this.enrichCollectionPayload((userCollection as any).collection);
    const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
    return {
      ...this.mapToExpandedResponse(userCollection),
      Collection: normalizedCollection,
      CollectionTagName: normalizedCollection?.CollectionTagName,
      PublisherName: normalizedCollection?.PublisherName,
      TagName: normalizedCollection?.TagName,
      TotalItemsCount: progress?.TotalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
      OwnedItemsCount: progress?.OwnedItemsCount ?? 0,
      MissingItemsCount: progress?.MissingItemsCount ?? 0,
      CopiesCount: progress?.CopiesCount ?? 0,
      CompletionPercentage: progress?.CompletionPercentage ?? 0,
      IncomingNewItemsCount: progress?.IncomingNewItemsCount ?? 0,
      IncomingNewRowsCount: progress?.IncomingNewRowsCount ?? 0,
      HasIncomingNewItems:
        Boolean((progress?.IncomingNewItemsCount ?? 0) > 0) || String(userCollection?.Status || '') === 'New',
      ValueSummary: this.toValueSummaryResponse(valueSummary, (userCollection as any).PricePaid),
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
      throw new NotFoundException(
        `UserCollection not found for user ${userId} and collection ${collectionId}`,
      );
    }

    const progressMap = await this.buildProgressByUserCollection(userId, [userCollection as any]);
    const valueSummaryMap = await this.buildValueSummaryByUserCollection(userId, [String((userCollection as any).Id)]);
    const progress = progressMap.get(String((userCollection as any).Id));
    const valueSummary = valueSummaryMap.get(String((userCollection as any).Id));
    const enrichedCollection = this.enrichCollectionPayload((userCollection as any).collection);
    const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);

    return {
      ...this.mapToExpandedResponse(userCollection),
      Collection: normalizedCollection,
      CollectionTagName: normalizedCollection?.CollectionTagName,
      PublisherName: normalizedCollection?.PublisherName,
      TagName: normalizedCollection?.TagName,
      TotalItemsCount: progress?.TotalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
      OwnedItemsCount: progress?.OwnedItemsCount ?? 0,
      MissingItemsCount: progress?.MissingItemsCount ?? 0,
      CopiesCount: progress?.CopiesCount ?? 0,
      CompletionPercentage: progress?.CompletionPercentage ?? 0,
      IncomingNewItemsCount: progress?.IncomingNewItemsCount ?? 0,
      IncomingNewRowsCount: progress?.IncomingNewRowsCount ?? 0,
      HasIncomingNewItems:
        Boolean((progress?.IncomingNewItemsCount ?? 0) > 0) || String((userCollection as any)?.Status || '') === 'New',
      ValueSummary: this.toValueSummaryResponse(valueSummary, (userCollection as any).PricePaid),
    } as any;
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
  const valueSummaryMap = await this.buildValueSummaryByUserCollection(
    userId,
    userCollections.map((uc: any) => String(uc.Id)),
  );

    // Mapear a respuesta enriquecida con datos de la colección + conteos precalculados
    return userCollections.map((uc) => {
      const progress = progressMap.get(String(uc.Id));
      const valueSummary = valueSummaryMap.get(String(uc.Id));
      const enrichedCollection = this.enrichCollectionPayload((uc as any).collection);
      const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
      return {
        ...this.mapToExpandedResponse(uc),
        Collection: normalizedCollection,
        CollectionTagName: normalizedCollection?.CollectionTagName,
        PublisherName: normalizedCollection?.PublisherName,
        TagName: normalizedCollection?.TagName,
        TotalItemsCount: progress?.TotalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
        OwnedItemsCount: progress?.OwnedItemsCount ?? 0,
        MissingItemsCount: progress?.MissingItemsCount ?? 0,
        CompletionPercentage: progress?.CompletionPercentage ?? 0,
        CopiesCount: progress?.CopiesCount ?? 0,
        IncomingNewItemsCount: progress?.IncomingNewItemsCount ?? 0,
        IncomingNewRowsCount: progress?.IncomingNewRowsCount ?? 0,
        HasIncomingNewItems:
          Boolean((progress?.IncomingNewItemsCount ?? 0) > 0) || String((uc as any)?.Status || '') === 'New',
        ValueSummary: this.toValueSummaryResponse(valueSummary, (uc as any).PricePaid),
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
    const valueSummaryMap = await this.buildValueSummaryByUserCollection(
      userId,
      userCollections.map((uc: any) => String(uc.Id)),
    );

    return userCollections.map((uc) => {
      const progress = progressMap.get(String(uc.Id));
      const valueSummary = valueSummaryMap.get(String(uc.Id));
      const enrichedCollection = this.enrichCollectionPayload((uc as any).collection);
      const normalizedCollection = this.mapCollectionToPascal(enrichedCollection);
      return {
        ...this.mapToExpandedResponse(uc),
        Collection: normalizedCollection,
        CollectionTagName: normalizedCollection?.CollectionTagName,
        PublisherName: normalizedCollection?.PublisherName,
        TagName: normalizedCollection?.TagName,
        TotalItemsCount: progress?.TotalItemsCount ?? this.getCollectionTotalItemsCount(enrichedCollection, 0),
        OwnedItemsCount: progress?.OwnedItemsCount ?? 0,
        MissingItemsCount: progress?.MissingItemsCount ?? 0,
        CompletionPercentage: progress?.CompletionPercentage ?? 0,
        CopiesCount: progress?.CopiesCount ?? 0,
        IncomingNewItemsCount: progress?.IncomingNewItemsCount ?? 0,
        IncomingNewRowsCount: progress?.IncomingNewRowsCount ?? 0,
        HasIncomingNewItems:
          Boolean((progress?.IncomingNewItemsCount ?? 0) > 0) || String((uc as any)?.Status || '') === 'New',
        ValueSummary: this.toValueSummaryResponse(valueSummary, (uc as any).PricePaid),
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
    const marketStatusesGate = new Set(['ForSale', 'ForTrade', 'ForAuction']);
    if (marketStatusesGate.has(String(nextStatus || ''))) {
      const nextPricePaid = getField<unknown>('PricePaid', 'pricePaid');
      const nextCurrency = getField<unknown>('Currency', 'currency');
      const nextLocation = getField<unknown>('Location', 'location');
      const nextCondition = getField<unknown>('Condition', 'condition');
      const nextAcquisitionType = getField<unknown>('AcquisitionType', 'acquisitionType');

      const condition = nextCondition !== undefined ? String(nextCondition) : String(existing.Condition || '');
      const acquisitionType = nextAcquisitionType !== undefined ? String(nextAcquisitionType) : String(existing.AcquisitionType || '');
      const currency = nextCurrency !== undefined ? String(nextCurrency).trim() : String(existing.Currency || '').trim();
      const location = nextLocation !== undefined ? String(nextLocation || '').trim() : String(existing.Location || '').trim();
      const pricePaid = Number(nextPricePaid !== undefined ? nextPricePaid : existing.PricePaid);

      const imageCount = await this.prismaService.userCollectionImage.count({ where: { UserCollectionId: id } });

      // Market valuation for a collection is satisfied if either:
      // 1) The bundle itself has PricePaid (>0), OR
      // 2) Every owned child item has CurrentEstimatedValue (>0).
      // This avoids false positives from partial paid sums on only a subset
      // of owned items.
      const bundlePricePaidValid = Number.isFinite(pricePaid) && pricePaid > 0;
      let marketValuationSatisfied = bundlePricePaidValid;
      let unappraisedItemsCount = 0;
      let totalOwnedItems = 0;
      if (!bundlePricePaidValid) {
        const ownedItems = await this.prismaService.userItem.findMany({
          where: { UserCollectionId: id, UserId: existing.UserId },
          select: { CurrentEstimatedValue: true },
        });
        totalOwnedItems = ownedItems.length;
        unappraisedItemsCount = ownedItems.filter((row: any) => {
          const v = row?.CurrentEstimatedValue != null ? Number(row.CurrentEstimatedValue) : null;
          return !(v != null && Number.isFinite(v) && v > 0);
        }).length;
        marketValuationSatisfied = totalOwnedItems > 0 && unappraisedItemsCount === 0;
      }

      const missing: string[] = [];
      if (!condition) missing.push('Condition');
      if (!acquisitionType) missing.push('AcquisitionType');
      if (!marketValuationSatisfied) {
        if (totalOwnedItems === 0) {
          missing.push('MarketValuation (setea PricePaid del bundle o avaluo de todos los items; la colección no tiene items)');
        } else {
          missing.push(`MarketValuation (faltan ${unappraisedItemsCount} items por avaluar o setea PricePaid del bundle)`);
        }
      }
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

    const existingAcquisitionType = String(existing.AcquisitionType || '').trim();
    const nextAcquisitionType = updateAcquisitionType !== undefined
      ? String(updateAcquisitionType || '').trim()
      : undefined;

    if (nextAcquisitionType === 'BundledWithCollection') {
      throw new ForbiddenException('BundledWithCollection is system-managed and cannot be set manually');
    }
    if (
      nextAcquisitionType !== undefined &&
      nextAcquisitionType !== existingAcquisitionType &&
      existingAcquisitionType &&
      existingAcquisitionType !== 'None'
    ) {
      throw new ForbiddenException('Collection acquisition type is locked after initial setup');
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
                assetType: 'USER_COLLECTION',
                assetRecordId: updated.Id,
                ownerActorId: updated.UserId,
                marketStatus: updated.Status,
                targetType: 'collection',
                targetId: updated.CollectionId,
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
        { attempts: 3, baseDelayMs: 2_000, maxDelayMs: 8_000, label: 'inventory.tracker.collection->trading' },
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

  /**
   * Move every "extra" UserItem (beyond the first copy per ItemId+ItemVersionId)
   * from a source UserCollection to a target UserCollection of the SAME template
   * (same `CollectionId`). Used by sellers who want to list a clean collection
   * without bundling duplicates.
   *
   * Constraints:
   *  - Both UserCollections must belong to the requesting actor.
   *  - Both must point to the SAME `CollectionId` (same template).
   *  - Source must not be in `Trading` state.
   */
  async moveDuplicates(
    sourceUserCollectionId: string,
    targetUserCollectionId: string,
    requestingActorId: string,
  ): Promise<{ movedCount: number; sourceUserCollectionId: string; targetUserCollectionId: string }> {
    if (sourceUserCollectionId === targetUserCollectionId) {
      throw new BadRequestException('Source and target collections must be different');
    }

    const [source, target] = await Promise.all([
      this.prismaService.userCollection.findUnique({ where: { Id: sourceUserCollectionId } }),
      this.prismaService.userCollection.findUnique({ where: { Id: targetUserCollectionId } }),
    ]);

    if (!source) throw new NotFoundException(`Source UserCollection ${sourceUserCollectionId} not found`);
    if (!target) throw new NotFoundException(`Target UserCollection ${targetUserCollectionId} not found`);

    if (String(source.UserId) !== String(requestingActorId) || String(target.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own one of the involved collections');
    }
    if (String(source.CollectionId) !== String(target.CollectionId)) {
      throw new BadRequestException('Source and target must belong to the same collection template');
    }
    if (source.Status === 'Trading') {
      throw new ForbiddenException('Source collection is in Trading state');
    }

    // Identify duplicates: keep the oldest UserItem per (ItemId, ItemVersionId),
    // every newer one is a duplicate to migrate.
    const items = await this.prismaService.userItem.findMany({
      where: { UserId: requestingActorId, UserCollectionId: sourceUserCollectionId },
      orderBy: { CreatedAt: 'asc' },
      select: { Id: true, ItemId: true, ItemVersionId: true, Status: true },
    });

    const seenKeys = new Set<string>();
    const toMoveIds: string[] = [];
    for (const row of items) {
      if (row.Status === 'Trading') continue; // Never relocate trading items.
      const key = `${row.ItemId}:${row.ItemVersionId || ''}`;
      if (seenKeys.has(key)) {
        toMoveIds.push(row.Id);
      } else {
        seenKeys.add(key);
      }
    }

    if (toMoveIds.length === 0) {
      return { movedCount: 0, sourceUserCollectionId, targetUserCollectionId };
    }

    await this.prismaService.userItem.updateMany({
      where: { Id: { in: toMoveIds } },
      data: { UserCollectionId: targetUserCollectionId },
    });

    void this.catalogStats.recalculateUserCollectionTotals(sourceUserCollectionId);
    void this.catalogStats.recalculateUserCollectionTotals(targetUserCollectionId);

    return { movedCount: toMoveIds.length, sourceUserCollectionId, targetUserCollectionId };
  }

  async giftToActor(
    userCollectionId: string,
    recipientActorId: string,
    requestingActorId: string,
  ): Promise<{ ok: true; recipientActorId: string; targetUserCollectionId: string }> {
    if (!recipientActorId || String(recipientActorId).trim() === String(requestingActorId)) {
      throw new BadRequestException('Invalid recipient');
    }

    const existing = await this.prismaService.userCollection.findUnique({
      where: { Id: userCollectionId },
      select: {
        Id: true,
        UserId: true,
        CollectionId: true,
        Status: true,
      },
    });
    if (!existing) throw new NotFoundException(`UserCollection ${userCollectionId} not found`);
    if (String(existing.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user collection');
    }
    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User collection is in Trading state and cannot be gifted');
    }

    const recipientExisting = await this.prismaService.userCollection.findFirst({
      where: { UserId: recipientActorId, CollectionId: existing.CollectionId },
      select: { Id: true },
    });
    if (recipientExisting) {
      throw new BadRequestException(
        'Recipient already owns this collection template — cannot gift a duplicate collection shell',
      );
    }

    const tradingItems = await this.prismaService.userItem.count({
      where: { UserCollectionId: userCollectionId, Status: 'Trading' },
    });
    if (tradingItems > 0) {
      throw new ForbiddenException('User collection has items in Trading state and cannot be gifted');
    }

    await this.prismaService.$transaction(async (tx) => {
      await tx.userCollection.update({
        where: { Id: userCollectionId },
        data: {
          UserId: recipientActorId,
          AcquisitionType: 'Gift',
          Status: 'New',
        },
      });

      await tx.userItem.updateMany({
        where: { UserCollectionId: userCollectionId },
        data: {
          UserId: recipientActorId,
          AcquisitionType: 'Gift',
          Status: 'New',
        },
      });
    });

    void this.catalogStats.recalculateUserCollectionTotals(userCollectionId);

    return { ok: true, recipientActorId, targetUserCollectionId: userCollectionId };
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
      PricePaid:
        userCollection.PricePaid != null
          ? Number(userCollection.PricePaid)
          : undefined,
      Currency: userCollection.Currency,
      CurrentEstimatedValue:
        userCollection.CurrentEstimatedValue != null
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
    const expanded = attachInventoryImages({
      ...(this.mapToResponse(userCollection) as any),
      inventoryImages: userCollection?.inventoryImages,
    }, 'inventoryImages');

    const normalizedImages = Array.isArray((expanded as any)?.inventoryImages)
      ? (expanded as any).inventoryImages.map((img: any) => ({
          url: String(img?.url || '').trim(),
          isPrimary: Boolean(img?.isPrimary),
          altText: img?.altText ?? null,
          visibility: img?.visibility ?? null,
        })).filter((img: any) => img.url)
      : [];

    return {
      ...(expanded as any),
      InventoryPrimaryImageUrl: (expanded as any)?.inventoryPrimaryImageUrl || null,
      InventoryImages: normalizedImages,
    };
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

    // First-uploader-seeds-catalog rule: if the wiki Collection has no imageUrl yet,
    // auto-promote this user-collection's primary image. Mirrors UserItem behavior.
    await this.maybePromoteFirstImageToWiki(userCollectionId, images);
  }

  /**
   * Mirrors the primary inventory image of this UserCollection into the
   * parent `Collection.imageUrl` (and `thumbnailUrl` when provided) on
   * EVERY primary change. The catalog cover always reflects the latest
   * community-uploaded primary image. Best-effort: failures are logged.
   *
   * Note: only mirrors when the image is publicly visible to keep private
   * inventory out of the catalog.
   */
  private async maybePromoteFirstImageToWiki(
    userCollectionId: string,
    images: ReturnType<typeof buildInventoryImagesPayload>,
  ): Promise<void> {
    try {
      const primary = images.find((img) => img.isPrimary) ?? images[0];
      if (!primary?.url) return;
      if (primary.visibility && primary.visibility !== 'PUBLIC') return;

      const userCollection = await this.prismaService.userCollection.findUnique({
        where: { Id: userCollectionId },
        select: {
          CollectionId: true,
          collection: { select: { id: true, imageUrl: true, thumbnailUrl: true } },
        },
      });
      const collection = userCollection?.collection;
      if (!collection) return;

      const patch: { imageUrl?: string; thumbnailUrl?: string } = {};
      if (collection.imageUrl !== primary.url) patch.imageUrl = primary.url;
      if (primary.thumbnailUrl && collection.thumbnailUrl !== primary.thumbnailUrl) {
        patch.thumbnailUrl = primary.thumbnailUrl;
      }
      if (!Object.keys(patch).length) return;

      await this.prismaService.collection.update({
        where: { id: collection.id },
        data: patch,
      });
    } catch (err) {
      console.warn(
        `[inventory] mirror primary image to wiki failed for userCollection=${userCollectionId}: ${String(err)}`,
      );
    }
  }

  private enrichCollectionPayload(collection: any) {
    if (!collection) return collection;
    const tagName = collection.collectionTag?.name || collection.collectionTagName || collection.tagName || null;
    const collectionTypeName = collection.collectionType?.name || collection.collectionTypeName || null;
    return {
      ...collection,
      tagName,
      collectionTagName: tagName,
      collectionTypeName,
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
      CollectionTypeName: collection.collectionType?.name || collection.collectionTypeName || null,
      ContainerType: collection.containerType || null,
      // Catalog-level market aggregates. These come from `recalculateCollectionPrices`
      // and the trading domain (lastTransaction*). Coerce Prisma Decimal -> Number.
      MarketPriceMin: collection.marketPriceMin != null ? Number(collection.marketPriceMin) : null,
      MarketPriceMax: collection.marketPriceMax != null ? Number(collection.marketPriceMax) : null,
      MarketPriceAvg: collection.marketPriceAvg != null ? Number(collection.marketPriceAvg) : null,
      MarketPriceMedian: collection.marketPriceMedian != null ? Number(collection.marketPriceMedian) : null,
      MarketPriceCurrency: collection.marketPriceCurrency || null,
      MarketPriceCount: collection.marketPriceCount != null ? Number(collection.marketPriceCount) : null,
      MarketStatsUpdatedAt: collection.marketStatsUpdatedAt
        ? new Date(collection.marketStatsUpdatedAt).toISOString()
        : null,
      LastTransactionAt: collection.lastTransactionAt
        ? new Date(collection.lastTransactionAt).toISOString()
        : null,
      LastTransactionPrice:
        collection.lastTransactionPrice != null ? Number(collection.lastTransactionPrice) : null,
      LastTransactionCurrency: collection.lastTransactionCurrency || null,
      // Inventory live counters (Phase A — DB triggers, exact)
      TotalCopiesReported:
        collection.totalCopiesReported != null ? Number(collection.totalCopiesReported) : null,
      ListingsForSaleCount:
        collection.listingsForSaleCount != null ? Number(collection.listingsForSaleCount) : null,
      ListingsForTradeCount:
        collection.listingsForTradeCount != null ? Number(collection.listingsForTradeCount) : null,
      ListingsForAuctionCount:
        collection.listingsForAuctionCount != null
          ? Number(collection.listingsForAuctionCount)
          : null,
      WishlistCount: collection.wishlistCount != null ? Number(collection.wishlistCount) : null,
      AdvisorTrackedCount:
        collection.advisorTrackedCount != null ? Number(collection.advisorTrackedCount) : null,
      ListingsCreatedCount:
        collection.listingsCreatedCount != null ? Number(collection.listingsCreatedCount) : null,
      ListingsRemovedCount:
        collection.listingsRemovedCount != null ? Number(collection.listingsRemovedCount) : null,
      ClosedListingsCount:
        collection.closedListingsCount != null ? Number(collection.closedListingsCount) : null,
      TotalListingDurationSeconds:
        collection.totalListingDurationSeconds != null
          ? Number(collection.totalListingDurationSeconds)
          : null,
      FirstListingAt: collection.firstListingAt
        ? new Date(collection.firstListingAt).toISOString()
        : null,
      LastListingAt: collection.lastListingAt
        ? new Date(collection.lastListingAt).toISOString()
        : null,
      FirstDelistAt: collection.firstDelistAt
        ? new Date(collection.firstDelistAt).toISOString()
        : null,
      LastDelistAt: collection.lastDelistAt
        ? new Date(collection.lastDelistAt).toISOString()
        : null,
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
        TotalItemsCount: number;
        OwnedItemsCount: number;
        MissingItemsCount: number;
        CopiesCount: number;
        CompletionPercentage: number;
        IncomingNewItemsCount: number;
        IncomingNewRowsCount: number;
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
        TotalItemsCount: totalItemsCount,
        OwnedItemsCount: ownedItemsCount,
        MissingItemsCount: missingItemsCount,
        CopiesCount: copiesCount,
        CompletionPercentage: completionPercentage,
        IncomingNewItemsCount: incomingNewSet.size,
        IncomingNewRowsCount: incomingNewRowCount,
      });
    });

    return progressByUserCollection;
  }

  /**
   * Per-userCollection rollup of children UserItem economics.
   *
   * Returns:
   *  - `totalPricePaid`: sum of every owned UserItem.PricePaid (price paid per-item).
   *  - `totalEstimatedValue`: sum of every owned UserItem.CurrentEstimatedValue.
   *  - `appraisedItemsCount`: owned items with a CurrentEstimatedValue set (>0).
   *    "Avaluado" = el item tiene un avalúo unitario (estimado) registrado, sin
   *    importar si fue compra (en cuyo caso por defecto = PricePaid) o si vino
   *    por trueque/regalo (entrada manual por el usuario).
   *  - `unappraisedItemsCount`: owned items WITHOUT a CurrentEstimatedValue
   *    (no se pueden tasar para venta/subasta hasta que el usuario complete su valor).
   *
   * Bundle price (UserCollection.PricePaid) is NOT folded here — it's a
   * separate concept ("paid for the collection as a whole bundle") and is
   * exposed directly on the row mapping.
   */
  /**
   * Converts the camelCase ValueSummary from buildValueSummaryByUserCollection
   * to the PascalCase contract shape expected by the API response, and computes
   * CanDistribute from the collection's own bundle PricePaid.
   */
  private toValueSummaryResponse(
    vs: { totalPricePaid: number; totalEstimatedValue: number; appraisedItemsCount: number; unappraisedItemsCount: number; bundledItemsCount: number; unevaluatedBundledItemsCount: number; canDistribute: boolean } | undefined,
    bundlePricePaid: number | null | undefined,
  ) {
    const bp = Number(bundlePricePaid ?? 0);
    const bundleIsSet = Number.isFinite(bp) && bp > 0;
    if (!vs) {
      return { TotalPricePaid: 0, TotalEstimatedValue: 0, AppraisedItemsCount: 0, UnappraisedItemsCount: 0, BundledItemsCount: 0, UnevaluatedBundledItemsCount: 0, CanDistribute: false };
    }
    return {
      TotalPricePaid: vs.totalPricePaid,
      TotalEstimatedValue: vs.totalEstimatedValue,
      AppraisedItemsCount: vs.appraisedItemsCount,
      UnappraisedItemsCount: vs.unappraisedItemsCount,
      BundledItemsCount: vs.bundledItemsCount,
      UnevaluatedBundledItemsCount: vs.unevaluatedBundledItemsCount,
      CanDistribute: bundleIsSet && (vs.unevaluatedBundledItemsCount > 0),
    };
  }

  private async buildValueSummaryByUserCollection(
    userId: string,
    userCollectionIds: string[],
  ): Promise<Map<string, { totalPricePaid: number; totalEstimatedValue: number; appraisedItemsCount: number; unappraisedItemsCount: number; bundledItemsCount: number; unevaluatedBundledItemsCount: number; canDistribute: boolean }>> {
    const summary = new Map<string, { totalPricePaid: number; totalEstimatedValue: number; appraisedItemsCount: number; unappraisedItemsCount: number; bundledItemsCount: number; unevaluatedBundledItemsCount: number; canDistribute: boolean }>();
    if (!userCollectionIds.length) return summary;

    const rows = await this.prismaService.userItem.findMany({
      where: { UserId: userId, UserCollectionId: { in: userCollectionIds } },
      select: { UserCollectionId: true, PricePaid: true, CurrentEstimatedValue: true, AcquisitionType: true },
    });

    rows.forEach((row: any) => {
      const id = String(row?.UserCollectionId || '');
      if (!id) return;
      const paidRaw = row?.PricePaid != null ? Number(row.PricePaid) : null;
      const estRaw = row?.CurrentEstimatedValue != null ? Number(row.CurrentEstimatedValue) : null;
      const paid = Number.isFinite(paidRaw as number) ? Number(paidRaw) : 0;
      const est = Number.isFinite(estRaw as number) ? Number(estRaw) : 0;
      const isAppraised = estRaw != null && Number.isFinite(estRaw as number) && (estRaw as number) > 0;
      const isBundled = String(row?.AcquisitionType || '') === 'BundledWithCollection';
      const isBundledUnevaluated = isBundled && (paidRaw === null || paidRaw === 0);
      const prev = summary.get(id) || {
        totalPricePaid: 0,
        totalEstimatedValue: 0,
        appraisedItemsCount: 0,
        unappraisedItemsCount: 0,
        bundledItemsCount: 0,
        unevaluatedBundledItemsCount: 0,
        canDistribute: false,
      };
      prev.totalPricePaid += paid;
      prev.totalEstimatedValue += est;
      if (isAppraised) prev.appraisedItemsCount += 1;
      else prev.unappraisedItemsCount += 1;
      if (isBundled) prev.bundledItemsCount += 1;
      if (isBundledUnevaluated) prev.unevaluatedBundledItemsCount += 1;
      summary.set(id, prev);
    });

    return summary;
  }

  /**
   * Distributes the bundle PricePaid across items that have
   * AcquisitionType=BundledWithCollection and no individual PricePaid set.
   *
   * Algorithm (rarity-weighted, largest-remainder rounding):
   *   RARITY_WEIGHTS = { COMMON:1, UNCOMMON:2, RARE:3, EPIC:4, LEGENDARY:5, MYTHIC:6 }
   *   1. residual = UserCollection.PricePaid - SUM(already-valued bundled items)
   *      (items with a manually set PricePaid are preserved unchanged)
   *   2. targets = bundled items WHERE PricePaid IS NULL
   *   3. For each target: rawShare = (weight / totalWeight) * residual
   *   4. Largest-remainder ensures SUM of assigned values == residual exactly.
   *
   * Partial collections, items added later, or copies extracted are handled
   * naturally: re-running distribution only fills items still missing a price.
   * Pass `force=true` to redistribute ALL bundled items (reset + recalculate).
   */
  async distributeBundlePricePaid(
    userCollectionId: string,
    requestingActorId: string,
    force = false,
  ): Promise<{ distributed: number; skipped: number; totalAssigned: number }> {
    const uc = await this.prismaService.userCollection.findUnique({
      where: { Id: userCollectionId },
      select: { Id: true, UserId: true, PricePaid: true, Currency: true },
    });
    if (!uc) throw new NotFoundException(`UserCollection ${userCollectionId} not found`);
    if (String(uc.UserId) !== String(requestingActorId)) {
      throw new ForbiddenException('You do not own this user collection');
    }
    const bundlePricePaid = Number(uc.PricePaid ?? 0);
    if (!Number.isFinite(bundlePricePaid) || bundlePricePaid <= 0) {
      throw new BadRequestException('Bundle PricePaid must be set (> 0) before distributing');
    }

    const RARITY_WEIGHTS: Record<string, number> = {
      COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, MYTHIC: 6,
    };

    const items = await this.prismaService.userItem.findMany({
      where: { UserCollectionId: userCollectionId, AcquisitionType: 'BundledWithCollection' as any },
      select: {
        Id: true,
        PricePaid: true,
        item: { select: { rarity: true } },
      },
    });

    if (items.length === 0) {
      return { distributed: 0, skipped: 0, totalAssigned: 0 };
    }

    // When force=true, reset existing prices on all bundled items before distributing.
    if (force) {
      await this.prismaService.userItem.updateMany({
        where: { UserCollectionId: userCollectionId, AcquisitionType: 'BundledWithCollection' as any },
        data: { PricePaid: null },
      });
      items.forEach((i: any) => { (i as any).PricePaid = null; });
    }

    // Separate already-valued items (preserve them) from targets (to distribute).
    const alreadyValued = items.filter((i: any) => {
      const p = Number(i.PricePaid ?? null);
      return Number.isFinite(p) && p > 0;
    });
    const targets = items.filter((i: any) => {
      const p = Number(i.PricePaid ?? null);
      return !Number.isFinite(p) || p <= 0;
    });

    const alreadyValuedTotal = alreadyValued.reduce((sum: number, i: any) => sum + Number(i.PricePaid), 0);
    const residual = bundlePricePaid - alreadyValuedTotal;

    if (targets.length === 0 || residual <= 0) {
      return { distributed: 0, skipped: items.length, totalAssigned: alreadyValuedTotal };
    }

    // Build weighted shares for targets.
    const weights = targets.map((item: any) => {
      const rarityKey = String(item.item?.rarity || '').toUpperCase();
      return RARITY_WEIGHTS[rarityKey] ?? 1; // fallback to COMMON weight
    });
    const totalWeight = weights.reduce((a: number, b: number) => a + b, 0);

    // Compute raw float shares then apply largest-remainder in cents to avoid
    // floating-point drift and ensure the sum == residual exactly.
    const SCALE = 100; // work in cents
    const residualCents = Math.round(residual * SCALE);
    const rawShares = weights.map((w: number) => (w / totalWeight) * residualCents);
    const flooredCents = rawShares.map(Math.floor);
    const remainders = rawShares.map((raw: number, i: number) => raw - flooredCents[i]);
    let leftoverCents = residualCents - flooredCents.reduce((a: number, b: number) => a + b, 0);

    // Distribute leftover cents to items with the largest fractional remainders.
    const order = remainders
      .map((r: number, i: number) => ({ i, r }))
      .sort((a: any, b: any) => b.r - a.r);
    for (const { i } of order) {
      if (leftoverCents <= 0) break;
      flooredCents[i]++;
      leftoverCents--;
    }

    // Persist the assigned prices.
    const currency = String(uc.Currency || 'USD');
    await Promise.all(
      targets.map((item: any, idx: number) => {
        const assignedValue = flooredCents[idx] / SCALE;
        return this.prismaService.userItem.update({
          where: { Id: item.Id },
          data: {
            PricePaid: assignedValue as any,
            Currency: currency,
            // Auto-fill estimated from paid if not already set.
            CurrentEstimatedValue: { setOnCreate: assignedValue } as any,
          },
        });
      }),
    );

    // Safely re-set CurrentEstimatedValue only where it is null/zero to avoid
    // overwriting manually-set appraisals. Use updateMany per-item.
    await Promise.all(
      targets.map((item: any, idx: number) => {
        const assignedValue = flooredCents[idx] / SCALE;
        return this.prismaService.userItem.updateMany({
          where: { Id: item.Id, CurrentEstimatedValue: null },
          data: { CurrentEstimatedValue: assignedValue as any },
        });
      }),
    );

    const totalAssigned = alreadyValuedTotal + targets.reduce((_: number, __: any, idx: number) => _ + flooredCents[idx] / SCALE, 0);
    return { distributed: targets.length, skipped: alreadyValued.length, totalAssigned };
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
