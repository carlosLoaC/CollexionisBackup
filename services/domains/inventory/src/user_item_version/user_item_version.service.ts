import {
    AcquisitionType,
    CreateUserItemVersionDto,
    ItemCondition,
    OwnershipStatus,
    UpdateUserItemVersionDto,
    UserItemVersionResponseDto,
} from '@collexionis/lib/dtos';
import { fetchWithTimeout, withColdStartRetry } from '@collexionis/lib/utils';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../catalog-stats.service';
import { attachInventoryImages, buildInventoryImagesPayload, hasInventoryImageMutation } from '../inventory-image.util';
import { PrismaService } from '../prisma.service';

const TRADING_API_URL = process.env.TRADING_API_URL || 'http://localhost:3008';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

@Injectable()
export class UserItemVersionService {
  private readonly logger = new Logger(UserItemVersionService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly catalogStats: CatalogStatsService,
  ) {}

  private normalizeNickname(value?: string | null): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    return value.trim().slice(0, 10);
  }

  async create(
    dto: CreateUserItemVersionDto,
    options?: { lite?: boolean },
  ): Promise<UserItemVersionResponseDto> {
    if (!dto.UserId) {
      throw new BadRequestException('Actor id is required');
    }

    // Verify existence and count existing copies in parallel to reduce create latency.
    const [itemVersion, existingCount] = await Promise.all([
      this.prismaService.itemVersion.findUnique({ where: { id: dto.ItemVersionId } }),
      this.prismaService.userItemVersion.count({
        where: { UserId: dto.UserId, ItemVersionId: dto.ItemVersionId },
      }),
    ]);

    if (!itemVersion) {
      throw new NotFoundException(
        `ItemVersion with id ${dto.ItemVersionId} not found`,
      );
    }

    // Permitir múltiples entradas del mismo elemento (el usuario puede tener varias copias con diferentes condiciones)
    const defaultNickname = this.normalizeNickname(`copia ${existingCount + 1}`) || `copia ${existingCount + 1}`;
    const numericPricePaid = dto.PricePaid != null ? Number(dto.PricePaid) : null;
    const hasExplicitEstimated = dto.CurrentEstimatedValue != null;
    const inferredEstimated = !hasExplicitEstimated && numericPricePaid != null && Number.isFinite(numericPricePaid) && numericPricePaid > 0
      ? Number(dto.PricePaid)
      : dto.CurrentEstimatedValue;

    const userItemVersion = await this.prismaService.userItemVersion.create({
      data: {
        UserId: dto.UserId,
        ItemVersionId: dto.ItemVersionId,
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

    await this.syncInventoryImages(userItemVersion.Id, dto);
    void this.catalogStats.recalculateOnItemVersionEntry(dto.ItemVersionId);

    // Fast path for optimistic clients: avoid expensive re-hydration query on create.
    if (options?.lite) {
      return this.mapToExpandedResponse(userItemVersion);
    }

    return this.findById(userItemVersion.Id);
  }

  async findById(id: string): Promise<UserItemVersionResponseDto> {
    const userItemVersion = await this.prismaService.userItemVersion.findUnique({
      where: { Id: id },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
        itemVersion: {
          include: {
            item: {
              include: {
                collection: { include: { publisher: true, collectionType: true } },
              },
            },
          },
        },
      },
    });

    if (!userItemVersion) {
      throw new NotFoundException(`UserItemVersion with id ${id} not found`);
    }

    return { ...this.mapToExpandedResponse(userItemVersion), itemVersion: (userItemVersion as any).itemVersion } as any;
  }

  async findByUserAndItemVersion(
    userId: string,
    itemVersionId: string,
  ): Promise<UserItemVersionResponseDto> {
    const userItemVersion = await this.prismaService.userItemVersion.findFirst({
      where: {
        UserId: userId,
        ItemVersionId: itemVersionId,
      },
      orderBy: { CreatedAt: 'desc' },
    });

    if (!userItemVersion) {
      throw new NotFoundException(
        `UserItemVersion not found for user ${userId} and itemVersion ${itemVersionId}`,
      );
    }

    return this.mapToResponse(userItemVersion);
  }

  async findByUser(
    userId: string,
    status?: OwnershipStatus,
    condition?: ItemCondition,
    acquisitionType?: AcquisitionType,
  ): Promise<UserItemVersionResponseDto[]> {
    const userItemVersions = await this.prismaService.userItemVersion.findMany({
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
        itemVersion: {
          include: {
            item: {
              include: {
                collection: { include: { publisher: true, collectionType: true } },
              },
            },
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItemVersions.map((uiv: any) => ({ ...this.mapToExpandedResponse(uiv), itemVersion: uiv.itemVersion }));
  }

  async update(
    id: string,
    dto: UpdateUserItemVersionDto,
  ): Promise<UserItemVersionResponseDto> {
    // Verify exists first
    const existing = await this.findById(id);

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item version is in Trading state and cannot be modified');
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

    const updateData: any = {
      UpdatedAt: new Date(),
    };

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

    // Keep valuation coherent for newly paid records: if caller sets PricePaid
    // but leaves CurrentEstimatedValue empty and record has no estimate yet,
    // mirror PricePaid as an initial estimate.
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

    // Stamp ListedAt when first transitioning into a marketplace status.
    if (willBeListed && !wasListed) updateData.ListedAt = new Date();
    else if (!willBeListed && wasListed) updateData.ListedAt = null;

    await this.prismaService.userItemVersion.update({
      where: { Id: id },
      data: updateData,
    });

    await this.syncInventoryImages(id, dto);

    const userItemVersion = await this.prismaService.userItemVersion.findUnique({
      where: { Id: id },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
      },
    });

    await this.notifyTrackerIfMarketActivation(existing as any, userItemVersion as any);

    // Recalculate market prices + rarity for the affected version (fire-and-forget)
    void this.catalogStats.recalculateOnItemVersionEntry((existing as any).ItemVersionId);

    return this.mapToExpandedResponse(userItemVersion);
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
                assetType: 'USER_ITEM_VERSION',
                assetRecordId: updated.Id,
                ownerActorId: updated.UserId,
                marketStatus: updated.Status,
                targetType: 'itemVersion',
                targetId: updated.ItemVersionId,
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
        { attempts: 3, baseDelayMs: 2_000, maxDelayMs: 8_000, label: 'inventory.tracker.itemVersion->trading' },
      );

      if (!response.ok) {
        this.logger.warn(`Wishlist tracker trigger failed for userItemVersion ${updated.Id}: ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(`Wishlist tracker trigger error for userItemVersion ${updated.Id}: ${String(error)}`);
    }
  }

  async delete(id: string): Promise<void> {
    // Verify exists first
    const existing = await this.findById(id);

    if (existing.Status === 'Trading') {
      throw new ForbiddenException('User item version is in Trading state and cannot be deleted');
    }

    await this.prismaService.userItemVersion.delete({
      where: { Id: id },
    });
  }

  async findByStatus(status: OwnershipStatus): Promise<UserItemVersionResponseDto[]> {
    const userItemVersions =
      await this.prismaService.userItemVersion.findMany({
        where: { Status: status },
        orderBy: { CreatedAt: 'desc' },
      });

    return userItemVersions.map((uiv) => this.mapToResponse(uiv));
  }

  async findByCondition(condition: ItemCondition): Promise<UserItemVersionResponseDto[]> {
    const userItemVersions =
      await this.prismaService.userItemVersion.findMany({
        where: { Condition: condition },
        orderBy: { CreatedAt: 'desc' },
      });

    return userItemVersions.map((uiv) => this.mapToResponse(uiv));
  }

  async findByAcquisitionType(
    acquisitionType: AcquisitionType,
  ): Promise<UserItemVersionResponseDto[]> {
    const userItemVersions =
      await this.prismaService.userItemVersion.findMany({
        where: { AcquisitionType: acquisitionType },
        orderBy: { CreatedAt: 'desc' },
      });

    return userItemVersions.map((uiv) => this.mapToResponse(uiv));
  }

  async getUserItemVersionStats(userId: string): Promise<any> {
    const itemVersions = await this.prismaService.userItemVersion.findMany({
      where: { UserId: userId },
    });

    const stats = {
      totalItemVersions: itemVersions.length,
      byStatus: {} as Record<string, number>,
      byCondition: {} as Record<string, number>,
      byAcquisitionType: {} as Record<string, number>,
      totalInvested: 0,
      totalEstimatedValue: 0,
    };

    for (const itemVersion of itemVersions) {
      stats.byStatus[itemVersion.Status] =
        (stats.byStatus[itemVersion.Status] || 0) + 1;
      stats.byCondition[itemVersion.Condition] =
        (stats.byCondition[itemVersion.Condition] || 0) + 1;
      stats.byAcquisitionType[itemVersion.AcquisitionType] =
        (stats.byAcquisitionType[itemVersion.AcquisitionType] || 0) + 1;

      if (itemVersion.PricePaid) {
        stats.totalInvested += Number(itemVersion.PricePaid);
      }
      if (itemVersion.CurrentEstimatedValue) {
        stats.totalEstimatedValue += Number(itemVersion.CurrentEstimatedValue);
      }
    }

    return stats;
  }

  async findByVersionAndUser(versionId: string, userId: string): Promise<UserItemVersionResponseDto[]> {
    const userItemVersions = await this.prismaService.userItemVersion.findMany({
      where: { ItemVersionId: versionId, UserId: userId },
      include: {
        inventoryImages: {
          orderBy: [{ IsPrimary: 'desc' }, { SortOrder: 'asc' }, { CreatedAt: 'asc' }],
        },
        itemVersion: {
          include: {
            item: {
              include: {
                collection: {
                  include: { publisher: true, collectionType: true },
                },
              },
            },
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return userItemVersions.map((uiv: any) => ({
      ...this.mapToExpandedResponse(uiv),
      itemVersion: uiv.itemVersion
    }));
  }

  private mapToResponse(userItemVersion: any): UserItemVersionResponseDto {
    return {
      Id: userItemVersion.Id,
      UserId: userItemVersion.UserId,
      ItemVersionId: userItemVersion.ItemVersionId,
      Status: userItemVersion.Status,
      AcquisitionType: userItemVersion.AcquisitionType,
      Condition: userItemVersion.Condition,
      PricePaid: userItemVersion.PricePaid
        ? Number(userItemVersion.PricePaid)
        : undefined,
      Currency: userItemVersion.Currency,
      CurrentEstimatedValue: userItemVersion.CurrentEstimatedValue
        ? Number(userItemVersion.CurrentEstimatedValue)
        : undefined,
      Location: userItemVersion.Location,
      StorageReference: userItemVersion.StorageReference,
      Nickname: userItemVersion.Nickname,
      Notes: userItemVersion.Notes,
      SpecialCharacteristics: userItemVersion.SpecialCharacteristics,
      CreatedAt: userItemVersion.CreatedAt,
      UpdatedAt: userItemVersion.UpdatedAt,
      CreatedBy: userItemVersion.CreatedBy,
      SourceTransactionId: userItemVersion.SourceTransactionId,
    };
  }

  private mapToExpandedResponse(userItemVersion: any): any {
    return attachInventoryImages({
      ...(this.mapToResponse(userItemVersion) as any),
      inventoryImages: userItemVersion?.inventoryImages,
    });
  }

  private async syncInventoryImages(userItemVersionId: string, input: any): Promise<void> {
    if (!hasInventoryImageMutation(input)) return;

    const images = buildInventoryImagesPayload(input);
    await this.prismaService.userItemVersionImage.deleteMany({ where: { UserItemVersionId: userItemVersionId } });

    if (!images.length) {
      return;
    }

    await this.prismaService.userItemVersionImage.createMany({
      data: images.map((image) => ({
        UserItemVersionId: userItemVersionId,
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

    // Mirror the primary inventory image into the parent ItemVersion.imageUrl
    // on every primary change. Mirrors the behavior of UserItem/UserCollection.
    await this.maybePromoteFirstImageToWiki(userItemVersionId, images);
  }

  /**
   * Mirrors the primary inventory image of this UserItemVersion into the
   * parent `ItemVersion.imageUrl` on every primary change. Best-effort:
   * failures are logged, not thrown.
   *
   * Only mirrors when the image is publicly visible to keep private
   * inventory out of the catalog.
   */
  private async maybePromoteFirstImageToWiki(
    userItemVersionId: string,
    images: ReturnType<typeof buildInventoryImagesPayload>,
  ): Promise<void> {
    try {
      const primary = images.find((img) => img.isPrimary) ?? images[0];
      if (!primary?.url) return;
      if (primary.visibility && primary.visibility !== 'PUBLIC') return;

      const record = await this.prismaService.userItemVersion.findUnique({
        where: { Id: userItemVersionId },
        select: {
          ItemVersionId: true,
          itemVersion: { select: { id: true, imageUrl: true } },
        },
      });
      const itemVersion = record?.itemVersion;
      if (!itemVersion) return;
      if (itemVersion.imageUrl === primary.url) return;

      await this.prismaService.itemVersion.update({
        where: { id: itemVersion.id },
        data: { imageUrl: primary.url },
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(
        `[inventory] mirror primary image to wiki failed for userItemVersion=${userItemVersionId}: ${String(err)}`,
      );
    }
  }
}
