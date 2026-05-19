import { TradingStatsDto } from '@collexionis/lib/dtos';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

type TradingStatus = 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

type TradingItemRecord = Record<string, any>;

type TradingStatsRecord = {
  totalItems: number;
  needsItemCount: number;
  mutualMatchCount: number;
  perfectMatchCount: number;
  forSaleCount: number;
  forTradeCount: number;
  forAuctionCount: number;
};

type InventorySnapshot = {
  ownedCollections: Set<string>;
  ownedItems: Set<string>;
  ownedItemVersions: Set<string>;
  ownedCollectionTags: Set<string>;
  missingItemIds: Set<string>;
  surplusOptions: TradingExchangeOption[];
};

type OwnerSnapshot = {
  ownedCollections: Set<string>;
  ownedItems: Set<string>;
  ownedItemVersions: Set<string>;
};

type TradingExchangeOption = {
  type: 'collection' | 'item' | 'itemVersion';
  userItemId: string;
  entityId: string;
  name: string;
  imageUrl: string;
  nickname?: string;
  collectionId?: string;
  collectionName?: string;
  collectionTagName?: string;
  itemNumber?: string;
  rarity?: string;
  condition?: string;
  inventoryValue?: number;
  currency?: string;
};

type TradingChainCandidate = {
  viaListingId: string;
  viaOwnerId: string;
  viaType: 'collection' | 'item' | 'itemVersion';
  viaEntityId: string;
  offerUserItemId: string;
};

type GeoPoint = {
  latitude: number;
  longitude: number;
};

type SnapshotCacheEntry<TSnapshot> = {
  snapshot: TSnapshot;
  expiresAt: number;
};

const OWNED_STATUSES: Array<'Active' | 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading'> = [
  'Active',
  'ForSale',
  'ForTrade',
  'ForAuction',
  'Trading',
];

const OFFERABLE_STATUSES = new Set(['Active', 'ForSale', 'ForTrade', 'ForAuction']);

const COUNTRY_CENTROIDS: Record<string, GeoPoint> = {
  AR: { latitude: -34.6037, longitude: -58.3816 },
  AU: { latitude: -35.2809, longitude: 149.13 },
  BR: { latitude: -15.7939, longitude: -47.8828 },
  CA: { latitude: 45.4215, longitude: -75.6972 },
  CL: { latitude: -33.4489, longitude: -70.6693 },
  CO: { latitude: 4.711, longitude: -74.0721 },
  DE: { latitude: 52.52, longitude: 13.405 },
  ES: { latitude: 40.4168, longitude: -3.7038 },
  FR: { latitude: 48.8566, longitude: 2.3522 },
  GB: { latitude: 51.5074, longitude: -0.1278 },
  IT: { latitude: 41.9028, longitude: 12.4964 },
  JP: { latitude: 35.6762, longitude: 139.6503 },
  KR: { latitude: 37.5665, longitude: 126.978 },
  MX: { latitude: 19.4326, longitude: -99.1332 },
  PE: { latitude: -12.0464, longitude: -77.0428 },
  PT: { latitude: 38.7223, longitude: -9.1393 },
  US: { latitude: 38.9072, longitude: -77.0369 },
  UY: { latitude: -34.9011, longitude: -56.1645 },
};

const CITY_COUNTRY_CENTROIDS: Record<string, GeoPoint> = {
  'AR:BUENOS AIRES': { latitude: -34.6037, longitude: -58.3816 },
  'AR:CORDOBA': { latitude: -31.4201, longitude: -64.1888 },
  'AR:ROSARIO': { latitude: -32.9442, longitude: -60.6505 },
  'BR:SAO PAULO': { latitude: -23.5505, longitude: -46.6333 },
  'BR:RIO DE JANEIRO': { latitude: -22.9068, longitude: -43.1729 },
  'CL:SANTIAGO': { latitude: -33.4489, longitude: -70.6693 },
  'CO:BOGOTA': { latitude: 4.711, longitude: -74.0721 },
  'CO:MEDELLIN': { latitude: 6.2442, longitude: -75.5812 },
  'DE:BERLIN': { latitude: 52.52, longitude: 13.405 },
  'ES:MADRID': { latitude: 40.4168, longitude: -3.7038 },
  'ES:BARCELONA': { latitude: 41.3874, longitude: 2.1686 },
  'FR:PARIS': { latitude: 48.8566, longitude: 2.3522 },
  'GB:LONDON': { latitude: 51.5074, longitude: -0.1278 },
  'IT:ROME': { latitude: 41.9028, longitude: 12.4964 },
  'JP:TOKYO': { latitude: 35.6762, longitude: 139.6503 },
  'KR:SEOUL': { latitude: 37.5665, longitude: 126.978 },
  'MX:CIUDAD DE MEXICO': { latitude: 19.4326, longitude: -99.1332 },
  'MX:GUADALAJARA': { latitude: 20.6597, longitude: -103.3496 },
  'PE:LIMA': { latitude: -12.0464, longitude: -77.0428 },
  'PT:LISBOA': { latitude: 38.7223, longitude: -9.1393 },
  'US:NEW YORK': { latitude: 40.7128, longitude: -74.006 },
  'US:LOS ANGELES': { latitude: 34.0522, longitude: -118.2437 },
  'US:MIAMI': { latitude: 25.7617, longitude: -80.1918 },
  'UY:MONTEVIDEO': { latitude: -34.9011, longitude: -56.1645 },
};

// Inverse lookup: given a city name (normalized — uppercase, no accents),
// guess the ISO-3166 alpha-2 country code. We derive this dictionary from
// the curated CITY_COUNTRY_CENTROIDS map so we never drift between the two,
// and we add a handful of beta-market cities that we ALWAYS want to resolve
// even before the user grants GPS permission (Cali → CO is the canonical
// example: the Colombia closed-beta cohort lives there).
const CITY_TO_COUNTRY: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const key of Object.keys(CITY_COUNTRY_CENTROIDS)) {
    const [code, city] = key.split(':');
    if (code && city && !map[city]) map[city] = code;
  }
  // Beta-market additions (cities NOT in the centroid map but that we still
  // want to resolve, otherwise their owners appear country-less on the
  // public showcase card). Keep this list short and curated.
  const extras: Record<string, string> = {
    CALI: 'CO',
    BARRANQUILLA: 'CO',
    CARTAGENA: 'CO',
    BUCARAMANGA: 'CO',
    PEREIRA: 'CO',
    MANIZALES: 'CO',
    IBAGUE: 'CO',
    CUCUTA: 'CO',
    SANTA_MARTA: 'CO',
    'SANTA MARTA': 'CO',
    MONTERREY: 'MX',
    PUEBLA: 'MX',
    QUITO: 'EC',
    GUAYAQUIL: 'EC',
    'SAN JOSE': 'CR',
    PANAMA: 'PA',
    'CIUDAD DE PANAMA': 'PA',
    CARACAS: 'VE',
    'LA PAZ': 'BO',
    ASUNCION: 'PY',
    'SAN JUAN': 'PR',
  };
  for (const [city, code] of Object.entries(extras)) {
    if (!map[city]) map[city] = code;
  }
  return map;
})();

function normalizeCityKey(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function inferCountryFromCity(city?: string | null): string | undefined {
  const key = normalizeCityKey(city);
  if (!key) return undefined;
  return CITY_TO_COUNTRY[key];
}

@Injectable()
export class MatchService {
  private readonly logger = new Logger('MatchService');
  private readonly cacheTtlMs = 2 * 60 * 1000;
  private readonly maxSnapshotCacheEntries = (() => {
    const parsed = Number(process.env.TRADING_MATCH_CACHE_MAX_ENTRIES || 500);
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 500;
  })();
  private readonly exchangeOptionLimit = 36;
  private readonly marketplaceFetchWindowCap = 300;
  private readonly userSnapshotCache = new Map<string, SnapshotCacheEntry<InventorySnapshot>>();
  private readonly ownerSnapshotCache = new Map<string, SnapshotCacheEntry<OwnerSnapshot>>();

  constructor(private readonly prisma: PrismaService) {}

  /**
  * Obtiene items y colecciones disponibles en el marketplace
  * (Status: ForSale, ForTrade o ForAuction) excluyendo los del usuario actual.
   */
  async getTrading(
    userId: string,
    options?: {
      status?: TradingStatus[];
      limit?: number;
      offset?: number;
      includeOwn?: boolean;
    },
  ): Promise<{ items: TradingItemRecord[]; total: number }> {
    const { items, total } = await this.fetchMarketplaceItems(userId, options);
    const includeOwn = options?.includeOwn === true;
    const matched = await this.applyMatching(userId, items, { includeStats: false });
    const rankedItems = includeOwn
      ? matched.items
      : await this.rankPublicShowcaseItems(userId, matched.items);
    return {
      items: rankedItems,
      total,
    };
  }

  /**
   * Recomienda items para trading inteligente.
   * - needsItem: usuario no lo tiene con Status Active
   * - mutualMatch: item ForTrade + usuario lo necesita + dueño necesita algo que el usuario tiene de sobra
   */
  async getRecommendations(
    userId: string,
    options?: {
      limit?: number;
      offset?: number;
      onlyMatches?: boolean;
    },
  ): Promise<{ items: TradingItemRecord[]; total: number; stats: TradingStatsRecord }> {
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;

    const { items: marketplaceItems } = await this.fetchMarketplaceItems(userId, {
      limit: limit * 3,
      offset,
    });

    const matched = await this.applyMatching(userId, marketplaceItems, {
      includeStats: true,
      onlyMatches: options?.onlyMatches,
    });

    const sortedItems = matched.items.sort((a, b) => {
      if (a.mutualMatch && !b.mutualMatch) return -1;
      if (!a.mutualMatch && b.mutualMatch) return 1;
      if (a.needsItem && !b.needsItem) return -1;
      if (!a.needsItem && b.needsItem) return 1;
      if (a.matchLevel === 'chain' && b.matchLevel !== 'chain') return -1;
      if (a.matchLevel !== 'chain' && b.matchLevel === 'chain') return 1;
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });

    return {
      items: sortedItems.slice(0, limit),
      total: matched.total,
      stats: matched.stats,
    };
  }

  private async fetchMarketplaceItems(
    userId: string,
    options?: { status?: TradingStatus[]; limit?: number; offset?: number; includeOwn?: boolean },
  ): Promise<{ items: TradingItemRecord[]; total: number }> {
    const allowedStatus: TradingStatus[] = ['ForSale', 'ForTrade', 'ForAuction'];
    const statusFilter: TradingStatus[] =
      options?.status?.filter((status) => allowedStatus.includes(status))?.length
        ? options.status.filter((status) => allowedStatus.includes(status))
        : allowedStatus;
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;
    const includeOwn = options?.includeOwn === true;
    const ownerScopeWhere = includeOwn ? { UserId: userId } : { UserId: { not: userId } };

    this.logger.log(`[matching] 🔍 fetchMarketplaceItems: userId=${userId} includeOwn=${includeOwn} status=${statusFilter.join(',')} limit=${limit} offset=${offset}`);

    const [totalCollections, totalItems, totalItemVersions, mySentOffers] = await Promise.all([
      this.prisma.userCollection.count({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
      }),
      this.prisma.userItem.count({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
      }),
      this.prisma.userItemVersion.count({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
      }),
      includeOwn
        ? Promise.resolve([])
        : this.prisma.tradingOffer.findMany({
            where: {
              FromUserId: userId,
            },
            select: {
              UserCollectionId: true,
              UserItemId: true,
              UserItemVersionId: true,
            },
          }),
    ]);

    const offeredCollectionRecordIds = new Set(
      mySentOffers
        .map((offer) => offer.UserCollectionId)
        .filter((id): id is string => Boolean(id)),
    );
    const offeredItemRecordIds = new Set(
      mySentOffers
        .map((offer) => offer.UserItemId)
        .filter((id): id is string => Boolean(id)),
    );
    const offeredItemVersionRecordIds = new Set(
      mySentOffers
        .map((offer) => offer.UserItemVersionId)
        .filter((id): id is string => Boolean(id)),
    );

    const [blockedCollections, blockedItems, blockedItemVersions] = await Promise.all([
      !includeOwn && offeredCollectionRecordIds.size
        ? this.prisma.userCollection.count({
            where: {
              Id: { in: Array.from(offeredCollectionRecordIds) },
              Status: { in: statusFilter },
              ...ownerScopeWhere,
            },
          })
        : Promise.resolve(0),
      !includeOwn && offeredItemRecordIds.size
        ? this.prisma.userItem.count({
            where: {
              Id: { in: Array.from(offeredItemRecordIds) },
              Status: { in: statusFilter },
              ...ownerScopeWhere,
            },
          })
        : Promise.resolve(0),
      !includeOwn && offeredItemVersionRecordIds.size
        ? this.prisma.userItemVersion.count({
            where: {
              Id: { in: Array.from(offeredItemVersionRecordIds) },
              Status: { in: statusFilter },
              ...ownerScopeWhere,
            },
          })
        : Promise.resolve(0),
    ]);

    const blockedListingsCount = blockedCollections + blockedItems + blockedItemVersions;
    const fetchWindow = Math.min(
      Math.max(limit + offset + blockedListingsCount, limit),
      this.marketplaceFetchWindowCap,
    );

    const [collections, items, itemVersions] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
        include: {
          collection: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              imageUrl: true,
              thumbnailUrl: true,
              year: true,
              edition: true,
              series: true,
              officialUrl: true,
              releaseDate: true,
              isLimitedEdition: true,
              totalPrintRun: true,
              rarity: true,
              publisher: {
                select: {
                  name: true,
                },
              },
              collectionTag: { select: { id: true, name: true } },
              collectionType: {
                select: {
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
        orderBy: { UpdatedAt: 'desc' },
        take: fetchWindow,
      }),
      this.prisma.userItem.findMany({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              imageUrl: true,
              number: true,
              rarity: true,
              subset: true,
              isChase: true,
              isPromo: true,
              isError: true,
              collection: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  description: true,
                  year: true,
                  edition: true,
                  series: true,
                  officialUrl: true,
                  releaseDate: true,
                  isLimitedEdition: true,
                  totalPrintRun: true,
                  publisher: {
                    select: {
                      name: true,
                    },
                  },
                  collectionTag: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { UpdatedAt: 'desc' },
        take: fetchWindow,
      }),
      this.prisma.userItemVersion.findMany({
        where: {
          Status: { in: statusFilter },
          ...ownerScopeWhere,
        },
        include: {
          itemVersion: {
            select: {
              id: true,
              versionName: true,
              versionCode: true,
              slug: true,
              imageUrl: true,
              estimatedValue: true,
              colorVariant: true,
              finish: true,
              serialNumberRange: true,
              autographDetails: true,
              gradingService: true,
              gradeValue: true,
              description: true,
              rarity: true,
              item: {
                select: {
                  id: true,
                  name: true,
                  number: true,
                  description: true,
                  imageUrl: true,
                  subset: true,
                  isChase: true,
                  isPromo: true,
                  isError: true,
                  collection: {
                    select: {
                      id: true,
                      name: true,
                      slug: true,
                      description: true,
                      year: true,
                      edition: true,
                      series: true,
                      officialUrl: true,
                      releaseDate: true,
                      isLimitedEdition: true,
                      totalPrintRun: true,
                      publisher: {
                        select: {
                          name: true,
                        },
                      },
                      collectionTag: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { UpdatedAt: 'desc' },
        take: fetchWindow,
      }),
    ]);

    this.logger.log(
      `[matching] 📊 Database query results: collections=${collections.length}/${totalCollections} items=${items.length}/${totalItems} versions=${itemVersions.length}/${totalItemVersions}`,
    );

    const collectionItems: TradingItemRecord[] = collections.map((uc: any) => {
      return ({
      id: uc.Id,
      type: 'collection',
      userId: uc.UserId,
      status: uc.Status as TradingStatus,
      entityId: uc.CollectionId,
      collectionId: uc.CollectionId,
      name: uc.collection.name,
      slug: uc.collection.slug,
      description: uc.collection.description || undefined,
      imageUrl: uc.collection.imageUrl || uc.collection.thumbnailUrl || '',
      collectionName: uc.collection.name,
      collectionYear: uc.collection.year || undefined,
      itemsCount: uc.collection.totalItems || undefined,
      publisherName: uc.collection.publisher?.name || undefined,
      edition: uc.collection.edition || undefined,
      series: uc.collection.series || undefined,
      officialUrl: uc.collection.officialUrl || undefined,
      releaseDate: uc.collection.releaseDate || undefined,
      isLimitedEdition: uc.collection.isLimitedEdition,
      totalPrintRun: uc.collection.totalPrintRun || undefined,
      rarity: uc.collection.rarity || undefined,
      typeName: uc.collection.collectionType?.name,
      condition: uc.Condition,
      acquisitionType: uc.AcquisitionType,
      pricePaid: uc.PricePaid ? parseFloat(uc.PricePaid.toString()) : undefined,
      askingPrice: uc.CurrentEstimatedValue
        ? parseFloat(uc.CurrentEstimatedValue.toString())
        : uc.PricePaid
        ? parseFloat(uc.PricePaid.toString())
        : undefined,
      currentEstimatedValue: uc.CurrentEstimatedValue
        ? parseFloat(uc.CurrentEstimatedValue.toString())
        : undefined,
      inventoryValue: uc.CurrentEstimatedValue
        ? parseFloat(uc.CurrentEstimatedValue.toString())
        : undefined,
      currency: uc.Currency,
      nickname: uc.Nickname || undefined,
      location: uc.Location || undefined,
      storageReference: uc.StorageReference || undefined,
      notes: uc.Notes || undefined,
      specialCharacteristics: uc.SpecialCharacteristics || undefined,
      updatedAt: uc.UpdatedAt,
      createdAt: uc.CreatedAt,
      needsItem: false,
      mutualMatch: false,
      perfectMatch: false,
      collectionTagId: uc.collection.collectionTag?.id,
      collectionTagName: uc.collection.collectionTag?.name,
      matchLevel: 'none',
      highlight: 'none',
      pulse: false,
      exchangeOptions: [],
      chainCandidates: [],
      });
    });

    const itemItems: TradingItemRecord[] = items.map((ui: any) => {
      return ({
      id: ui.Id,
      type: 'item',
      userId: ui.UserId,
      status: ui.Status as TradingStatus,
      entityId: ui.ItemId,
      collectionId: ui.item.collection?.id,
      name: ui.item.name,
      slug: ui.item.slug,
      description: ui.item.description || undefined,
      imageUrl: ui.item.imageUrl || '',
      itemNumber: ui.item.number || undefined,
      collectionName: ui.item.collection?.name,
      collectionYear: ui.item.collection?.year || undefined,
      publisherName: ui.item.collection?.publisher?.name || undefined,
      edition: ui.item.collection?.edition || undefined,
      series: ui.item.collection?.series || undefined,
      officialUrl: ui.item.collection?.officialUrl || undefined,
      releaseDate: ui.item.collection?.releaseDate || undefined,
      isLimitedEdition: ui.item.collection?.isLimitedEdition,
      totalPrintRun: ui.item.collection?.totalPrintRun || undefined,
      rarity: ui.item.rarity || undefined,
      subset: ui.item.subset || undefined,
      isChase: ui.item.isChase,
      isPromo: ui.item.isPromo,
      isError: ui.item.isError,
      condition: ui.Condition,
      acquisitionType: ui.AcquisitionType,
      pricePaid: ui.PricePaid ? parseFloat(ui.PricePaid.toString()) : undefined,
      askingPrice: undefined,
      currentEstimatedValue: ui.CurrentEstimatedValue
        ? parseFloat(ui.CurrentEstimatedValue.toString())
        : undefined,
      currency: ui.Currency,
      nickname: ui.Nickname || undefined,
      location: ui.Location || undefined,
      storageReference: ui.StorageReference || undefined,
      notes: ui.Notes || undefined,
      specialCharacteristics: ui.SpecialCharacteristics || undefined,
      updatedAt: ui.UpdatedAt,
      createdAt: ui.CreatedAt,
      needsItem: false,
      mutualMatch: false,
      perfectMatch: false,
      collectionTagId: ui.item.collection?.collectionTag?.id,
      collectionTagName: ui.item.collection?.collectionTag?.name,
      matchLevel: 'none',
      highlight: 'none',
      pulse: false,
      exchangeOptions: [],
      chainCandidates: [],
      });
    });

    const itemVersionItems: TradingItemRecord[] = itemVersions.map((uiv: any) => {
      return ({
      id: uiv.Id,
      type: 'itemVersion',
      userId: uiv.UserId,
      status: uiv.Status as TradingStatus,
      entityId: uiv.ItemVersionId,
      collectionId: uiv.itemVersion?.item?.collection?.id,
      name: uiv.itemVersion?.versionName || uiv.itemVersion?.item?.name,
      slug: uiv.itemVersion?.slug || '',
      description: uiv.itemVersion?.description || uiv.itemVersion?.item?.description || undefined,
      versionName: uiv.itemVersion?.versionName || undefined,
      versionCode: uiv.itemVersion?.versionCode || undefined,
      colorVariant: uiv.itemVersion?.colorVariant || undefined,
      finish: uiv.itemVersion?.finish || undefined,
      serialNumberRange: uiv.itemVersion?.serialNumberRange || undefined,
      autographDetails: uiv.itemVersion?.autographDetails || undefined,
      gradingService: uiv.itemVersion?.gradingService || undefined,
      gradeValue: uiv.itemVersion?.gradeValue || undefined,
      imageUrl: uiv.itemVersion?.imageUrl || uiv.itemVersion?.item?.imageUrl || '',
      itemNumber: uiv.itemVersion?.item?.number || undefined,
      collectionName: uiv.itemVersion?.item?.collection?.name,
      collectionYear: uiv.itemVersion?.item?.collection?.year || undefined,
      publisherName: uiv.itemVersion?.item?.collection?.publisher?.name || undefined,
      edition: uiv.itemVersion?.item?.collection?.edition || undefined,
      series: uiv.itemVersion?.item?.collection?.series || undefined,
      officialUrl: uiv.itemVersion?.item?.collection?.officialUrl || undefined,
      releaseDate: uiv.itemVersion?.item?.collection?.releaseDate || undefined,
      isLimitedEdition: uiv.itemVersion?.item?.collection?.isLimitedEdition,
      totalPrintRun: uiv.itemVersion?.item?.collection?.totalPrintRun || undefined,
      subset: uiv.itemVersion?.item?.subset || undefined,
      isChase: uiv.itemVersion?.item?.isChase,
      isPromo: uiv.itemVersion?.item?.isPromo,
      isError: uiv.itemVersion?.item?.isError,
      rarity: uiv.itemVersion?.rarity || uiv.itemVersion?.item?.rarity || undefined,
      condition: uiv.Condition,
      acquisitionType: uiv.AcquisitionType,
      pricePaid: uiv.PricePaid ? parseFloat(uiv.PricePaid.toString()) : undefined,
      askingPrice: uiv.CurrentEstimatedValue
        ? parseFloat(uiv.CurrentEstimatedValue.toString())
        : uiv.PricePaid
        ? parseFloat(uiv.PricePaid.toString())
        : undefined,
      currentEstimatedValue: uiv.CurrentEstimatedValue
        ? parseFloat(uiv.CurrentEstimatedValue.toString())
        : undefined,
      templateMarketValue: uiv.itemVersion?.estimatedValue
        ? parseFloat(uiv.itemVersion.estimatedValue.toString())
        : undefined,
      inventoryValue: uiv.CurrentEstimatedValue
        ? parseFloat(uiv.CurrentEstimatedValue.toString())
        : undefined,
      currency: uiv.Currency,
      nickname: uiv.Nickname || undefined,
      location: uiv.Location || undefined,
      storageReference: uiv.StorageReference || undefined,
      notes: uiv.Notes || undefined,
      specialCharacteristics: uiv.SpecialCharacteristics || undefined,
      updatedAt: uiv.UpdatedAt,
      createdAt: uiv.CreatedAt,
      needsItem: false,
      mutualMatch: false,
      perfectMatch: false,
      collectionTagId: uiv.itemVersion?.item?.collection?.collectionTag?.id,
      collectionTagName: uiv.itemVersion?.item?.collection?.collectionTag?.name,
      matchLevel: 'none',
      highlight: 'none',
      pulse: false,
      exchangeOptions: [],
      chainCandidates: [],
      });
    });

    const allFetchedItems = [...collectionItems, ...itemItems, ...itemVersionItems];
    const unofferedItems = includeOwn
      ? allFetchedItems
      : allFetchedItems.filter((entry) => {
          if (entry.type === 'collection') {
            return !offeredCollectionRecordIds.has(entry.id);
          }
          if (entry.type === 'item') {
            return !offeredItemRecordIds.has(entry.id);
          }
          return !offeredItemVersionRecordIds.has(entry.id);
        });

    if (!includeOwn) {
      this.logger.log(
        `[matching] 🚫 filtered already-offered listings: offers=${mySentOffers.length} before=${allFetchedItems.length} after=${unofferedItems.length}`,
      );
    }

    const pagedItems = unofferedItems
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(offset, offset + limit);

    const marketStatsByEntity = new Map<string, { min: number; max: number; sum: number; count: number }>();
    for (const entry of pagedItems) {
      const price = Number(entry.askingPrice);
      if (!Number.isFinite(price) || price <= 0) continue;
      const key = `${entry.type}:${entry.entityId}`;
      const current = marketStatsByEntity.get(key);
      if (!current) {
        marketStatsByEntity.set(key, { min: price, max: price, sum: price, count: 1 });
        continue;
      }
      current.min = Math.min(current.min, price);
      current.max = Math.max(current.max, price);
      current.sum += price;
      current.count += 1;
    }

    for (const entry of pagedItems) {
      const key = `${entry.type}:${entry.entityId}`;
      const stats = marketStatsByEntity.get(key);
      if (!stats) continue;
      entry.marketMinPrice = stats.min;
      entry.marketMaxPrice = stats.max;
      entry.marketAvgPrice = stats.count ? Number((stats.sum / stats.count).toFixed(2)) : undefined;
    }

    for (const entry of pagedItems) {
      if (!entry.templateMarketValue) {
        entry.templateMarketValue = entry.marketAvgPrice ?? entry.marketMaxPrice ?? entry.currentEstimatedValue;
      }
      if (!entry.inventoryValue) {
        entry.inventoryValue = entry.currentEstimatedValue;
      }
    }

    const collectionListings = pagedItems.filter((entry) => entry.type === 'collection');
    if (collectionListings.length > 0) {
      const ownerIds = Array.from(new Set(collectionListings.map((entry) => entry.userId)));
      const collectionIds = Array.from(new Set(collectionListings.map((entry) => entry.entityId)));

      const [ownerItems, ownerItemVersions, templateItemVersions] = await Promise.all([
        this.prisma.userItem.findMany({
          where: {
            UserId: { in: ownerIds },
            Status: { in: OWNED_STATUSES },
            item: { collectionId: { in: collectionIds } },
          },
          select: {
            UserId: true,
            CurrentEstimatedValue: true,
            item: { select: { collectionId: true } },
          },
        }),
        this.prisma.userItemVersion.findMany({
          where: {
            UserId: { in: ownerIds },
            Status: { in: OWNED_STATUSES },
            itemVersion: { item: { collectionId: { in: collectionIds } } },
          },
          select: {
            UserId: true,
            CurrentEstimatedValue: true,
            itemVersion: { select: { item: { select: { collectionId: true } } } },
          },
        }),
        this.prisma.itemVersion.findMany({
          where: { item: { collectionId: { in: collectionIds } } },
          select: {
            estimatedValue: true,
            item: { select: { collectionId: true } },
          },
        }),
      ]);

      const ownerCollectionAgg = new Map<string, { ownedCount: number; inventoryValue: number }>();
      const addOwnerCollectionAgg = (ownerId: string, collectionId: string, rawValue: any) => {
        const key = `${ownerId}:${collectionId}`;
        const current = ownerCollectionAgg.get(key) ?? { ownedCount: 0, inventoryValue: 0 };
        current.ownedCount += 1;
        const numericValue = rawValue ? parseFloat(rawValue.toString()) : 0;
        if (Number.isFinite(numericValue)) {
          current.inventoryValue += numericValue;
        }
        ownerCollectionAgg.set(key, current);
      };

      ownerItems.forEach((row) => addOwnerCollectionAgg(row.UserId, row.item.collectionId, row.CurrentEstimatedValue));
      ownerItemVersions.forEach((row) =>
        addOwnerCollectionAgg(row.UserId, row.itemVersion.item.collectionId, row.CurrentEstimatedValue)
      );

      const templateCollectionValue = new Map<string, number>();
      templateItemVersions.forEach((row) => {
        const collectionId = row.item.collectionId;
        const current = templateCollectionValue.get(collectionId) ?? 0;
        const numericValue = row.estimatedValue ? parseFloat(row.estimatedValue.toString()) : 0;
        templateCollectionValue.set(collectionId, current + (Number.isFinite(numericValue) ? numericValue : 0));
      });

      collectionListings.forEach((entry) => {
        const agg = ownerCollectionAgg.get(`${entry.userId}:${entry.entityId}`);
        const totalItems = entry.itemsCount ?? 0;
        const ownedCount = agg?.ownedCount ?? 0;
        entry.ownedItemsCount = ownedCount;
        entry.collectionCompletion = totalItems > 0 ? Number(((ownedCount / totalItems) * 100).toFixed(2)) : 0;
        entry.collectionInventoryValue = agg ? Number(agg.inventoryValue.toFixed(2)) : 0;
        entry.collectionMarketValue = Number((templateCollectionValue.get(entry.entityId) ?? 0).toFixed(2));
      });
    }

    return {
      items: pagedItems,
      total: totalCollections + totalItems + totalItemVersions - blockedListingsCount,
    };
  }

  private async applyMatching(
    userId: string,
    items: TradingItemRecord[],
    options: { onlyMatches?: boolean; includeStats: boolean },
  ): Promise<{ items: TradingItemRecord[]; total: number; stats: TradingStatsRecord }>{
    const snapshot = await this.getUserSnapshot(userId);
    const committedOfferedItemIds = await this.getCommittedOfferedItemIds(userId);
    const availableSurplusOptions = committedOfferedItemIds.size
      ? snapshot.surplusOptions.filter((option) => !committedOfferedItemIds.has(option.userItemId))
      : snapshot.surplusOptions;

    const needsEvaluated = items.map((item) => ({
      item,
      needsItem: this.isNeededByUser(item, snapshot),
    }));

    const ownerIdsToCheck = new Set<string>();
    if (availableSurplusOptions.length) {
      for (const entry of needsEvaluated) {
        if (!entry.needsItem) continue;
        if (entry.item.status !== 'ForTrade' && entry.item.status !== 'ForAuction') continue;
        ownerIdsToCheck.add(entry.item.userId);
      }
    }

    const ownerSnapshots = await this.getOwnerSnapshots(Array.from(ownerIdsToCheck));
    const ownerNeedsFromMe = new Map<string, TradingExchangeOption[]>();

    if (availableSurplusOptions.length) {
      for (const ownerId of ownerIdsToCheck) {
        const ownerSnapshot = ownerSnapshots.get(ownerId);
        if (!ownerSnapshot) continue;
        ownerNeedsFromMe.set(
          ownerId,
          this.buildExchangeOptions(availableSurplusOptions, ownerSnapshot, this.exchangeOptionLimit),
        );
      }
    }

    const enrichedItems: TradingItemRecord[] = [];
    let needsItemCount = 0;
    let mutualMatchCount = 0;
    let perfectMatchCount = 0;

    for (const entry of needsEvaluated) {
      const { item, needsItem } = entry;
      const exchangeOptions =
        needsItem && (item.status === 'ForTrade' || item.status === 'ForAuction')
          ? ownerNeedsFromMe.get(item.userId) || []
          : [];

      const mutualMatch = exchangeOptions.length > 0;
      let chainCandidates: TradingChainCandidate[] = [];

      if (needsItem && item.status === 'ForTrade' && !mutualMatch) {
        chainCandidates = this.computeChainCandidates(
          item,
          items,
          ownerSnapshots,
          ownerNeedsFromMe,
        );
      }

      const chainMatch = chainCandidates.length > 0;

      const { matchLevel, highlight, pulse, matchTier } = this.resolveHighlight(item.status, {
        needsItem,
        mutualMatch,
        chainMatch,
      });

      const perfectMatch = matchTier === 'FM';

      const enriched: TradingItemRecord = {
        ...item,
        needsItem,
        mutualMatch,
        perfectMatch,
        matchLevel,
        highlight,
        pulse,
        matchTier,
        exchangeOptions,
        chainCandidates,
      };

      if (needsItem) needsItemCount++;
      if (mutualMatch) mutualMatchCount++;
      if (perfectMatch) perfectMatchCount++;

      if (options.onlyMatches && !needsItem && !mutualMatch && !chainMatch) {
        continue;
      }

      enrichedItems.push(enriched);
    }

    const forSaleCount = enrichedItems.filter((i) => i.status === 'ForSale').length;
    const forTradeCount = enrichedItems.filter((i) => i.status === 'ForTrade').length;
    const forAuctionCount = enrichedItems.filter((i) => i.status === 'ForAuction').length;

    const stats: TradingStatsRecord = {
      totalItems: enrichedItems.length,
      needsItemCount,
      mutualMatchCount,
      perfectMatchCount,
      forSaleCount,
      forTradeCount,
      forAuctionCount,
    };

    return {
      items: enrichedItems,
      total: enrichedItems.length,
      stats,
    };
  }

  private async getUserSnapshot(userId: string): Promise<InventorySnapshot> {
    const cached = this.getCachedSnapshot(this.userSnapshotCache, userId);
    if (cached) {
      return cached;
    }

    const [userCollections, userItems, userItemVersions] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: { UserId: userId, Status: { in: OWNED_STATUSES } },
        include: {
          collection: {
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrl: true,
              thumbnailUrl: true,
              rarity: true,
              collectionTag: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.userItem.findMany({
        where: { UserId: userId, Status: { in: OWNED_STATUSES } },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              imageUrl: true,
              number: true,
              rarity: true,
              collection: {
                select: {
                  id: true,
                  name: true,
                  collectionTag: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.userItemVersion.findMany({
        where: { UserId: userId, Status: { in: OWNED_STATUSES } },
        include: {
          itemVersion: {
            select: {
              id: true,
              versionName: true,
              imageUrl: true,
              rarity: true,
              item: {
                select: {
                  id: true,
                  name: true,
                  number: true,
                  imageUrl: true,
                  collection: {
                    select: {
                      id: true,
                      name: true,
                      collectionTag: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const ownedCollections = new Set(userCollections.map((uc: any) => uc.CollectionId));
    const ownedItems = new Set(userItems.map((ui: any) => ui.ItemId));
    const ownedItemVersions = new Set(userItemVersions.map((uiv: any) => uiv.ItemVersionId));
    const ownedCollectionTags = new Set<string>();

    for (const uc of userCollections as any[]) {
      const tagId = uc.collection?.collectionTag?.id;
      if (tagId) ownedCollectionTags.add(tagId);
    }

    const collectionCopyCounts = new Map<string, number>();
    for (const uc of userCollections as any[]) {
      collectionCopyCounts.set(uc.CollectionId, (collectionCopyCounts.get(uc.CollectionId) || 0) + 1);
    }

    const itemCopyCounts = new Map<string, number>();
    for (const ui of userItems as any[]) {
      itemCopyCounts.set(ui.ItemId, (itemCopyCounts.get(ui.ItemId) || 0) + 1);
    }

    const itemVersionCopyCounts = new Map<string, number>();
    for (const uiv of userItemVersions as any[]) {
      itemVersionCopyCounts.set(
        uiv.ItemVersionId,
        (itemVersionCopyCounts.get(uiv.ItemVersionId) || 0) + 1,
      );
    }

    const surplusOptions: TradingExchangeOption[] = [];
    const seenOfferableIds = new Set<string>();

    const pushOfferOption = (option: TradingExchangeOption | null | undefined) => {
      if (!option?.userItemId) return;
      if (seenOfferableIds.has(option.userItemId)) return;
      seenOfferableIds.add(option.userItemId);
      surplusOptions.push(option);
    };

    const appendExtraCopies = <T>(
      entries: T[],
      entityIdResolver: (entry: T) => string,
      createdAtResolver: (entry: T) => Date,
      mapper: (entry: T) => TradingExchangeOption,
    ) => {
      const byEntity = new Map<string, T[]>();
      for (const entry of entries) {
        const entityId = entityIdResolver(entry);
        if (!entityId) continue;
        if (!byEntity.has(entityId)) byEntity.set(entityId, []);
        byEntity.get(entityId)?.push(entry);
      }

      for (const [, group] of byEntity) {
        if (group.length <= 1) continue;
        const sorted = [...group].sort(
          (a, b) => createdAtResolver(a).getTime() - createdAtResolver(b).getTime(),
        );
        const extras = sorted.slice(1);
        for (const extra of extras) {
          pushOfferOption(mapper(extra));
        }
      }
    };

    appendExtraCopies(
      userCollections as any[],
      (uc: any) => uc.CollectionId,
      (uc: any) => uc.CreatedAt,
      (uc: any) => ({
        type: 'collection',
        userItemId: uc.Id,
        entityId: uc.CollectionId,
        name: uc.collection?.name,
        imageUrl: uc.collection?.imageUrl || uc.collection?.thumbnailUrl || '',
        nickname: uc.Nickname || undefined,
        collectionId: uc.CollectionId,
        collectionName: uc.collection?.name,
        collectionTagName: uc.collection?.collectionTag?.name || undefined,
        rarity: uc.collection?.rarity || undefined,
        condition: uc.Condition,
        inventoryValue: uc.CurrentEstimatedValue
          ? parseFloat(uc.CurrentEstimatedValue.toString())
          : uc.PricePaid
          ? parseFloat(uc.PricePaid.toString())
          : undefined,
        currency: uc.Currency || undefined,
      }),
    );

    appendExtraCopies(
      userItems as any[],
      (ui: any) => ui.ItemId,
      (ui: any) => ui.CreatedAt,
      (ui: any) => ({
        type: 'item',
        userItemId: ui.Id,
        entityId: ui.ItemId,
        name: ui.item?.name,
        imageUrl: ui.item?.imageUrl || '',
        nickname: ui.Nickname || undefined,
        collectionId: ui.item?.collection?.id,
        collectionName: ui.item?.collection?.name,
        collectionTagName: ui.item?.collection?.collectionTag?.name || undefined,
        itemNumber: ui.item?.number || undefined,
        rarity: ui.item?.rarity || undefined,
        condition: ui.Condition,
        inventoryValue: ui.CurrentEstimatedValue
          ? parseFloat(ui.CurrentEstimatedValue.toString())
          : ui.PricePaid
          ? parseFloat(ui.PricePaid.toString())
          : undefined,
        currency: ui.Currency || undefined,
      }),
    );

    appendExtraCopies(
      userItemVersions as any[],
      (uiv: any) => uiv.ItemVersionId,
      (uiv: any) => uiv.CreatedAt,
      (uiv: any) => ({
        type: 'itemVersion',
        userItemId: uiv.Id,
        entityId: uiv.ItemVersionId,
        name: uiv.itemVersion?.versionName || uiv.itemVersion?.item?.name,
        imageUrl: uiv.itemVersion?.imageUrl || uiv.itemVersion?.item?.imageUrl || '',
        nickname: uiv.Nickname || undefined,
        collectionId: uiv.itemVersion?.item?.collection?.id,
        collectionName: uiv.itemVersion?.item?.collection?.name,
        collectionTagName: uiv.itemVersion?.item?.collection?.collectionTag?.name || undefined,
        itemNumber: uiv.itemVersion?.item?.number || undefined,
        rarity: uiv.itemVersion?.rarity || uiv.itemVersion?.item?.rarity || undefined,
        condition: uiv.Condition,
        inventoryValue: uiv.CurrentEstimatedValue
          ? parseFloat(uiv.CurrentEstimatedValue.toString())
          : uiv.PricePaid
          ? parseFloat(uiv.PricePaid.toString())
          : undefined,
        currency: uiv.Currency || undefined,
      }),
    );

    // Also include all actor-owned assets currently offerable, not only duplicated copies.
    // This avoids missing full matches when a user has a single but tradable/listed asset.
    for (const uc of userCollections as any[]) {
      if (!OFFERABLE_STATUSES.has(String(uc.Status))) continue;
      pushOfferOption({
        type: 'collection',
        userItemId: uc.Id,
        entityId: uc.CollectionId,
        name: uc.collection?.name,
        imageUrl: uc.collection?.imageUrl || uc.collection?.thumbnailUrl || '',
        nickname: uc.Nickname || undefined,
        collectionId: uc.CollectionId,
        collectionName: uc.collection?.name,
        collectionTagName: uc.collection?.collectionTag?.name || undefined,
        rarity: uc.collection?.rarity || undefined,
        condition: uc.Condition,
        inventoryValue: uc.CurrentEstimatedValue
          ? parseFloat(uc.CurrentEstimatedValue.toString())
          : uc.PricePaid
          ? parseFloat(uc.PricePaid.toString())
          : undefined,
        currency: uc.Currency || undefined,
      });
    }

    for (const ui of userItems as any[]) {
      if (!OFFERABLE_STATUSES.has(String(ui.Status))) continue;
      pushOfferOption({
        type: 'item',
        userItemId: ui.Id,
        entityId: ui.ItemId,
        name: ui.item?.name,
        imageUrl: ui.item?.imageUrl || '',
        nickname: ui.Nickname || undefined,
        collectionId: ui.item?.collection?.id,
        collectionName: ui.item?.collection?.name,
        collectionTagName: ui.item?.collection?.collectionTag?.name || undefined,
        itemNumber: ui.item?.number || undefined,
        rarity: ui.item?.rarity || undefined,
        condition: ui.Condition,
        inventoryValue: ui.CurrentEstimatedValue
          ? parseFloat(ui.CurrentEstimatedValue.toString())
          : ui.PricePaid
          ? parseFloat(ui.PricePaid.toString())
          : undefined,
        currency: ui.Currency || undefined,
      });
    }

    for (const uiv of userItemVersions as any[]) {
      if (!OFFERABLE_STATUSES.has(String(uiv.Status))) continue;
      pushOfferOption({
        type: 'itemVersion',
        userItemId: uiv.Id,
        entityId: uiv.ItemVersionId,
        name: uiv.itemVersion?.versionName || uiv.itemVersion?.item?.name,
        imageUrl: uiv.itemVersion?.imageUrl || uiv.itemVersion?.item?.imageUrl || '',
        nickname: uiv.Nickname || undefined,
        collectionId: uiv.itemVersion?.item?.collection?.id,
        collectionName: uiv.itemVersion?.item?.collection?.name,
        collectionTagName: uiv.itemVersion?.item?.collection?.collectionTag?.name || undefined,
        itemNumber: uiv.itemVersion?.item?.number || undefined,
        rarity: uiv.itemVersion?.rarity || uiv.itemVersion?.item?.rarity || undefined,
        condition: uiv.Condition,
        inventoryValue: uiv.CurrentEstimatedValue
          ? parseFloat(uiv.CurrentEstimatedValue.toString())
          : uiv.PricePaid
          ? parseFloat(uiv.PricePaid.toString())
          : undefined,
        currency: uiv.Currency || undefined,
      });
    }

    let missingItemIds = new Set<string>();
    const ownedCollectionIdList = Array.from(ownedCollections);
    if (ownedCollectionIdList.length) {
      const ownedItemList = Array.from(ownedItems);
      const missingItems = await this.prisma.item.findMany({
        where: {
          collectionId: { in: ownedCollectionIdList },
          ...(ownedItemList.length ? { id: { notIn: ownedItemList } } : {}),
        },
        select: { id: true },
      });
      missingItemIds = new Set(missingItems.map((item) => item.id));
    }

    const snapshot: InventorySnapshot = {
      ownedCollections,
      ownedItems,
      ownedItemVersions,
      ownedCollectionTags,
      missingItemIds,
      surplusOptions,
    };

    this.setCachedSnapshot(this.userSnapshotCache, userId, snapshot);

    return snapshot;
  }

  private async getCommittedOfferedItemIds(userId: string): Promise<Set<string>> {
    const activeOffers = await this.prisma.tradingOffer.findMany({
      where: {
        FromUserId: userId,
        OR: [
          { Status: 'PENDING' },
          { Status: 'ACCEPTED', transaction: { is: null } },
          {
            Status: 'ACCEPTED',
            transaction: {
              is: {
                Status: { in: ['PENDING_CONFIRMATION', 'DISPUTED'] },
              },
            },
          },
        ],
      },
      select: {
        OfferedUserItemIds: true,
      },
    });

    const committed = new Set<string>();
    for (const offer of activeOffers) {
      for (const offeredId of offer.OfferedUserItemIds || []) {
        if (offeredId) committed.add(offeredId);
      }
    }

    return committed;
  }

  private async getOwnerSnapshots(ownerIds: string[]): Promise<Map<string, OwnerSnapshot>> {
    const resolved = new Map<string, OwnerSnapshot>();
    const missingOwnerIds: string[] = [];

    for (const ownerId of ownerIds) {
      const cached = this.getCachedSnapshot(this.ownerSnapshotCache, ownerId);
      if (cached) {
        resolved.set(ownerId, cached);
      } else {
        missingOwnerIds.push(ownerId);
      }
    }

    if (missingOwnerIds.length) {
      const [ownerCollections, ownerItems, ownerItemVersions] = await Promise.all([
        this.prisma.userCollection.findMany({
          where: { UserId: { in: missingOwnerIds }, Status: { in: OWNED_STATUSES } },
          select: { UserId: true, CollectionId: true },
        }),
        this.prisma.userItem.findMany({
          where: { UserId: { in: missingOwnerIds }, Status: { in: OWNED_STATUSES } },
          select: { UserId: true, ItemId: true },
        }),
        this.prisma.userItemVersion.findMany({
          where: { UserId: { in: missingOwnerIds }, Status: { in: OWNED_STATUSES } },
          select: { UserId: true, ItemVersionId: true },
        }),
      ]);

      for (const ownerId of missingOwnerIds) {
        const snapshot: OwnerSnapshot = {
          ownedCollections: new Set(),
          ownedItems: new Set(),
          ownedItemVersions: new Set(),
        };
        resolved.set(ownerId, snapshot);
        this.setCachedSnapshot(this.ownerSnapshotCache, ownerId, snapshot);
      }

      for (const oc of ownerCollections as any[]) {
        resolved.get(oc.UserId)?.ownedCollections.add(oc.CollectionId);
      }

      for (const oi of ownerItems as any[]) {
        resolved.get(oi.UserId)?.ownedItems.add(oi.ItemId);
      }

      for (const oiv of ownerItemVersions as any[]) {
        resolved.get(oiv.UserId)?.ownedItemVersions.add(oiv.ItemVersionId);
      }
    }

    return resolved;
  }

  private getCachedSnapshot<TSnapshot>(
    cache: Map<string, SnapshotCacheEntry<TSnapshot>>,
    key: string,
  ): TSnapshot | undefined {
    this.pruneExpiredSnapshotEntries(cache);
    const entry = cache.get(key);
    if (!entry) {
      return undefined;
    }

    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return undefined;
    }

    cache.delete(key);
    cache.set(key, entry);
    return entry.snapshot;
  }

  private setCachedSnapshot<TSnapshot>(
    cache: Map<string, SnapshotCacheEntry<TSnapshot>>,
    key: string,
    snapshot: TSnapshot,
  ): void {
    this.pruneExpiredSnapshotEntries(cache);
    cache.delete(key);
    cache.set(key, {
      snapshot,
      expiresAt: Date.now() + this.cacheTtlMs,
    });

    while (cache.size > this.maxSnapshotCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (!oldestKey) break;
      cache.delete(oldestKey);
    }
  }

  private pruneExpiredSnapshotEntries<TSnapshot>(cache: Map<string, SnapshotCacheEntry<TSnapshot>>): void {
    const now = Date.now();
    for (const [key, entry] of cache.entries()) {
      if (entry.expiresAt <= now) {
        cache.delete(key);
      }
    }
  }

  private isNeededByUser(item: TradingItemRecord, snapshot: InventorySnapshot): boolean {
    if (item.type === 'collection') {
      if (!item.collectionTagId) return false;
      return !snapshot.ownedCollections.has(item.entityId) && snapshot.ownedCollectionTags.has(item.collectionTagId);
    }
    if (item.type === 'itemVersion') {
      return !snapshot.ownedItemVersions.has(item.entityId);
    }
    return snapshot.missingItemIds.has(item.entityId);
  }

  private async rankPublicShowcaseItems(userId: string, items: TradingItemRecord[]): Promise<TradingItemRecord[]> {
    if (items.length <= 1) return items;

    const ownerIds = Array.from(new Set(items.map((item) => item.userId).filter(Boolean)));
    const [viewerSnapshot, locationMap, locationMetaMap] = await Promise.all([
      this.getUserSnapshot(userId),
      this.getUserLocations([userId, ...ownerIds]),
      this.getUserLocationMeta([userId, ...ownerIds]),
    ]);

    const viewerLocation = locationMap.get(userId);

    const enriched = items.map((item) => {
      const ownerLocation = locationMap.get(item.userId);
      const rawDistance =
        viewerLocation && ownerLocation
          ? this.haversineDistanceKm(viewerLocation, ownerLocation)
          : undefined;
      const distanceKm = Number.isFinite(rawDistance) ? Number((rawDistance as number).toFixed(1)) : undefined;
      const ownerMeta = locationMetaMap.get(item.userId);
      // distanceLabel is the qualitative micro-line ("Muy cerca", "Cerca",
      // "Media distancia", "Lejos"). It must NEVER fall back to city or
      // country code — those are exposed through dedicated `ownerCity`
      // and `ownerCountry` fields so the client can compose the owner row
      // as `Ciudad, País · 1.2 km · Muy cerca` without ambiguity.
      const distanceLabel = this.resolveDistanceLabel(distanceKm);

      const hasSameCollection =
        (item.type === 'collection' && viewerSnapshot.ownedCollections.has(item.entityId)) ||
        (!!item.collectionId && viewerSnapshot.ownedCollections.has(item.collectionId));
      const hasSameTag = !!item.collectionTagId && viewerSnapshot.ownedCollectionTags.has(item.collectionTagId);
      const affinity = hasSameCollection || hasSameTag ? 1 : 0;

      return {
        ...item,
        distanceKm,
        distanceLabel,
        // Owner public identity — see MarketplaceItem comments. These are
        // explicitly preserved through projectToPublicShowcase.
        ownerDisplayName: ownerMeta?.displayName,
        ownerAvatarUrl: ownerMeta?.avatarUrl,
        ownerCity: ownerMeta?.city,
        ownerCountry: ownerMeta?.countryCode,
        _affinity: affinity,
      } as TradingItemRecord & { distanceKm?: number; distanceLabel?: string; _affinity: number };
    });

    enriched.sort((a: any, b: any) => {
      const aHasDistance = Number.isFinite(a.distanceKm as number);
      const bHasDistance = Number.isFinite(b.distanceKm as number);

      if (aHasDistance !== bHasDistance) {
        return aHasDistance ? -1 : 1;
      }

      if (aHasDistance && bHasDistance) {
        const distanceDiff = (a.distanceKm as number) - (b.distanceKm as number);
        if (distanceDiff !== 0) return distanceDiff;
      }

      const recencyDiff = b.updatedAt.getTime() - a.updatedAt.getTime();
      if (recencyDiff !== 0) return recencyDiff;

      if (a._affinity !== b._affinity) {
        return b._affinity - a._affinity;
      }

      if (a.needsItem !== b.needsItem) return a.needsItem ? -1 : 1;
      if (a.mutualMatch !== b.mutualMatch) return a.mutualMatch ? -1 : 1;
      return 0;
    });

    return enriched.map(({ _affinity, ...item }) =>
      this.projectToPublicShowcase(item as TradingItemRecord),
    );
  }

  /**
   * Strips inventory-private fields from a trading item before it leaves the
   * server for a public-scope consumer (e.g. Vitrina Pública).
   *
   * Rationale: `fetchMarketplaceItems` rehydrates raw inventory rows including
   * owner-only attributes (acquisition price, storage location, nickname,
   * personal notes). Those must never cross the network on `scope=public`.
   * This projection is the single chokepoint applied by
   * `rankPublicShowcaseItems`, so any future field added to the inventory
   * model needs an explicit decision here before it can leak.
   */
  private projectToPublicShowcase(item: TradingItemRecord): TradingItemRecord {
    const {
      // Fields explicitly stripped — owner-private inventory metadata.
      pricePaid: _pricePaid,
      acquisitionType: _acquisitionType,
      nickname: _nickname,
      location: _location,
      storageReference: _storageReference,
      notes: _notes,
      specialCharacteristics: _specialCharacteristics,
      inventoryValue: _inventoryValue,
      ...publicProjection
    } = item as Record<string, unknown>;
    void _pricePaid;
    void _acquisitionType;
    void _nickname;
    void _location;
    void _storageReference;
    void _notes;
    void _specialCharacteristics;
    void _inventoryValue;
    return publicProjection as TradingItemRecord;
  }

  private async getUserLocations(userIds: string[]): Promise<Map<string, GeoPoint>> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    if (!uniqueUserIds.length) return new Map<string, GeoPoint>();

    // CRITICAL: Inventory tables (UserCollection.UserId, UserItem.UserId,
    // UserItemVersion.UserId) reference Actor.id, NOT Profile.id. Likewise
    // the controller resolves x-actor-id which is an Actor ID. We therefore
    // must look up Actor → Profile → UserSettings, not Profile by id.
    // Querying Profile.findMany by Actor IDs silently returns an empty set
    // and was the root cause of distances never appearing for any user.
    const actors = await this.prisma.actor.findMany({
      where: {
        id: {
          in: uniqueUserIds,
        },
      },
      select: {
        id: true,
        profile: {
          select: {
            countryCode: true,
            city: true,
            geoCountryCode: true,
            geoCity: true,
            userSettings: {
              select: {
                locationPrecision: true,
                lastLatitude: true,
                lastLongitude: true,
              },
            },
          },
        },
      },
    });

    const locations = new Map<string, GeoPoint>();
    for (const actor of actors) {
      const profile = actor.profile;
      if (!profile) continue;
      const precision = String(profile.userSettings?.locationPrecision || '').toLowerCase();

      const latitude = this.toFiniteNumber(profile.userSettings?.lastLatitude);
      const longitude = this.toFiniteNumber(profile.userSettings?.lastLongitude);

      const point =
        precision !== 'off' && latitude !== null && longitude !== null
          ? { latitude, longitude }
          : this.getCityCountryFallbackPoint(profile.geoCountryCode || profile.countryCode, profile.geoCity || profile.city)
            || this.getCountryFallbackPoint(profile.geoCountryCode || profile.countryCode);

      if (!point) continue;

      locations.set(actor.id, point);
    }

    return locations;
  }

  private async getUserLocationMeta(
    userIds: string[],
  ): Promise<Map<string, { city?: string; countryCode?: string; displayName?: string; avatarUrl?: string }>> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    const meta = new Map<string, { city?: string; countryCode?: string; displayName?: string; avatarUrl?: string }>();
    if (!uniqueUserIds.length) return meta;

    // Same Actor → Profile chain as getUserLocations (see comment above).
    // We also include `displayName` and `avatarUrl` so the public showcase
    // can render an OwnerChip without a second round-trip to a profile
    // service. These fields are explicitly public-safe.
    const actors = await this.prisma.actor.findMany({
      where: { id: { in: uniqueUserIds } },
      select: {
        id: true,
        profile: {
          select: {
            city: true,
            countryCode: true,
            geoCity: true,
            geoCountryCode: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    for (const actor of actors) {
      const profile = actor.profile;
      if (!profile) continue;
      const city = (profile.geoCity || profile.city || '').trim() || undefined;
      // Country resolution chain:
      //   1. profile.geoCountryCode (auto-detected from device GPS sync)
      //   2. profile.countryCode    (user-entered or seeded from device locale)
      //   3. inferCountryFromCity   (last-resort lookup so users that never
      //                              granted location permission, or whose
      //                              account predates the seeding logic, still
      //                              show a country on the public showcase
      //                              card instead of looking broken).
      let countryCode = (profile.geoCountryCode || profile.countryCode || '').trim() || undefined;
      if (!countryCode) {
        countryCode = inferCountryFromCity(city);
      }
      const displayName = (profile.displayName || '').trim() || undefined;
      const avatarUrl = (profile.avatarUrl || '').trim() || undefined;
      if (city || countryCode || displayName || avatarUrl) {
        meta.set(actor.id, { city, countryCode, displayName, avatarUrl });
      }
    }

    return meta;
  }

  private getCountryFallbackPoint(countryCode?: string | null): GeoPoint | undefined {
    const code = String(countryCode || '').trim().toUpperCase();
    if (!code) return undefined;
    return COUNTRY_CENTROIDS[code];
  }

  private getCityCountryFallbackPoint(countryCode?: string | null, city?: string | null): GeoPoint | undefined {
    const code = String(countryCode || '').trim().toUpperCase();
    const normalizedCity = this.normalizeCity(city);
    if (!code || !normalizedCity) return undefined;
    return CITY_COUNTRY_CENTROIDS[`${code}:${normalizedCity}`];
  }

  private normalizeCity(city?: string | null): string {
    const raw = String(city || '').trim();
    if (!raw) return '';
    return raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .toUpperCase();
  }

  private toFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    return numeric;
  }

  private haversineDistanceKm(origin: GeoPoint, destination: GeoPoint): number {
    const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
    const earthRadiusKm = 6371;

    const latDelta = toRadians(destination.latitude - origin.latitude);
    const lonDelta = toRadians(destination.longitude - origin.longitude);
    const lat1 = toRadians(origin.latitude);
    const lat2 = toRadians(destination.latitude);

    const a =
      Math.sin(latDelta / 2) * Math.sin(latDelta / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(lonDelta / 2) * Math.sin(lonDelta / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return earthRadiusKm * c;
  }

  private resolveDistanceLabel(distanceKm?: number): string | undefined {
    if (!Number.isFinite(Number(distanceKm))) return undefined;
    const value = Number(distanceKm);
    if (value <= 1) return 'Muy cerca';
    if (value <= 10) return 'Cerca';
    if (value <= 50) return 'Media distancia';
    return 'Lejos';
  }

  private buildExchangeOptions(
    surplusOptions: TradingExchangeOption[],
    ownerSnapshot: OwnerSnapshot,
    limit: number,
  ): TradingExchangeOption[] {
    const results: TradingExchangeOption[] = [];
    for (const option of surplusOptions) {
      if (this.ownerHasEntity(ownerSnapshot, option.type, option.entityId)) continue;
      results.push(option);
      if (results.length >= limit) break;
    }
    return results;
  }

  private ownerHasEntity(
    ownerSnapshot: OwnerSnapshot,
    type: 'collection' | 'item' | 'itemVersion',
    entityId: string,
  ): boolean {
    if (type === 'collection') return ownerSnapshot.ownedCollections.has(entityId);
    if (type === 'itemVersion') return ownerSnapshot.ownedItemVersions.has(entityId);
    return ownerSnapshot.ownedItems.has(entityId);
  }

  private computeChainCandidates(
    targetItem: TradingItemRecord,
    items: TradingItemRecord[],
    ownerSnapshots: Map<string, OwnerSnapshot>,
    ownerNeedsFromMe: Map<string, TradingExchangeOption[]>,
  ): TradingChainCandidate[] {
    const ownerSnapshot = ownerSnapshots.get(targetItem.userId);
    if (!ownerSnapshot) return [];

    const candidates: TradingChainCandidate[] = [];
    for (const other of items) {
      if (other.userId === targetItem.userId) continue;
      const needsFromMe = ownerNeedsFromMe.get(other.userId);
      if (!needsFromMe || needsFromMe.length === 0) continue;
      if (this.ownerHasEntity(ownerSnapshot, other.type, other.entityId)) continue;

      candidates.push({
        viaListingId: other.id,
        viaOwnerId: other.userId,
        viaType: other.type,
        viaEntityId: other.entityId,
        offerUserItemId: needsFromMe[0].userItemId,
      });

      if (candidates.length >= 3) break;
    }

    return candidates;
  }

  private resolveHighlight(
    status: TradingStatus,
    flags: { needsItem: boolean; mutualMatch: boolean; chainMatch: boolean },
  ): {
    matchLevel: 'none' | 'needs' | 'mutual' | 'chain';
    highlight: 'none' | 'gold' | 'orange';
    pulse: boolean;
    matchTier: 'NA' | 'M' | 'FM';
  } {
    if (status === 'ForSale') {
      if (flags.needsItem) {
        return { matchLevel: 'needs', highlight: 'gold', pulse: true, matchTier: 'FM' };
      }
      return { matchLevel: 'none', highlight: 'none', pulse: false, matchTier: 'NA' };
    }

    if (status === 'ForTrade' || status === 'ForAuction') {
      if (flags.needsItem && flags.mutualMatch) {
        return { matchLevel: 'mutual', highlight: 'gold', pulse: true, matchTier: 'FM' };
      }

      if (flags.chainMatch) {
        return { matchLevel: 'chain', highlight: 'orange', pulse: false, matchTier: 'M' };
      }

      if (flags.needsItem) {
        return { matchLevel: 'needs', highlight: 'orange', pulse: false, matchTier: 'M' };
      }

      return { matchLevel: 'none', highlight: 'none', pulse: false, matchTier: 'NA' };
    }

    return { matchLevel: 'none', highlight: 'none', pulse: false, matchTier: 'NA' };
  }

  /**
   * Estadisticas globales (conteos por status). No depende del usuario.
   */
  async getTradingStats(): Promise<TradingStatsDto> {
    const [
      forSaleCollections,
      forTradeCollections,
      forAuctionCollections,
      forSaleItems,
      forTradeItems,
      forAuctionItems,
      forSaleItemVersions,
      forTradeItemVersions,
      forAuctionItemVersions,
    ] = await Promise.all([
      this.prisma.userCollection.count({ where: { Status: 'ForSale' } }),
      this.prisma.userCollection.count({ where: { Status: 'ForTrade' } }),
      this.prisma.userCollection.count({ where: { Status: 'ForAuction' } }),
      this.prisma.userItem.count({ where: { Status: 'ForSale' } }),
      this.prisma.userItem.count({ where: { Status: 'ForTrade' } }),
      this.prisma.userItem.count({ where: { Status: 'ForAuction' } }),
      this.prisma.userItemVersion.count({ where: { Status: 'ForSale' } }),
      this.prisma.userItemVersion.count({ where: { Status: 'ForTrade' } }),
      this.prisma.userItemVersion.count({ where: { Status: 'ForAuction' } }),
    ]);

    const forSaleCount = forSaleCollections + forSaleItems + forSaleItemVersions;
    const forTradeCount = forTradeCollections + forTradeItems + forTradeItemVersions;
    const forAuctionCount = forAuctionCollections + forAuctionItems + forAuctionItemVersions;
    const totalItems = forSaleCount + forTradeCount + forAuctionCount;

    return {
      TotalItems: totalItems,
      NeedsItemCount: 0,
      MutualMatchCount: 0,
      PerfectMatchCount: 0,
      ForSaleCount: forSaleCount,
      ForTradeCount: forTradeCount,
      ForAuctionCount: forAuctionCount,
    };
  }
}
