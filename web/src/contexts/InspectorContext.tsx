'use client';

import { Rarity } from '@collexionis/lib';
import { governanceApi } from '@collexionis/lib/api';
import type { GovernanceEntityType } from '@collexionis/lib';
import { createContext, ReactNode, useCallback, useContext, useState } from 'react';

/**
 * Estado de un asset de usuario (item)
 */
export enum UserAssetStatus {
  OWNED = 'OWNED',
  SOLD = 'SOLD',
  TRADED = 'TRADED',
  LOST = 'LOST',
  EXCHANGE = 'EXCHANGE',
  SALE = 'SALE',
  AUCTION = 'AUCTION',
}

/**
 * Representa una copia específica de un item que posee el usuario
 */
export interface UserItemCopy {
  id: string;
  name?: string;
  nickname?: string;
  condition?: string;
  quantity?: number;
  status?: UserAssetStatus;
  grade?: number;
  acquiredAt?: string;
  purchasePrice?: number;
  location?: string;
  askingPrice?: number;
  minimumPrice?: number;
  auctionStartPrice?: number;
  ownedItemsCount?: number;
  completionPercentage?: number;
  totalCount?: number;
}

/**
 * Tipos de datos que puede mostrar el Inspector
 */
export type InspectorKind =
  | 'collection'
  | 'collection-template'
  | 'item'
  | 'offers'
  | 'my-collection'
  | 'collections-overview'
  | 'showcase-item'
  | 'public-showcase-item'
  | 'showcase-collection'
  | 'public-showcase-collection';

export interface ShowcaseExchangeOption {
  type: 'collection' | 'item' | 'itemVersion';
  userItemId: string;
  entityId: string;
  name: string;
  imageUrl: string;
  collectionName?: string;
  itemNumber?: string;
  rarity?: string;
}

export interface ShowcaseChainCandidate {
  viaListingId: string;
  viaOwnerId: string;
  viaType: 'collection' | 'item' | 'itemVersion';
  viaEntityId: string;
  offerUserItemId: string;
}

/**
 * Datos principales del Inspector
 */
export interface InspectorData {
  kind?: InspectorKind;
  id?: string;
  itemId?: string;
  userItemId?: string;
  userItemVersionId?: string;
  userCollectionId?: string;
  ownerId?: string;
  listingType?: 'collection' | 'item' | 'itemVersion';
  userItems?: UserItemCopy[];
  activeCopyIndex?: number;
  name?: string;
  number?: string;
  description?: string;
  imageUrl?: string;
  images?: string[];
  collection?: {
    id: string;
    name: string;
    year?: number;
    manufacturer?: string;
    itemsCount?: number;
    rarity?: Rarity | string;
    hasAlbum?: boolean;
  };
  stats?: {
    totalCopies?: number;
    userCopies?: number;
    completionPercentage?: number;
    views?: number;
    likes?: number;
    offers?: number;
    ownedItemsCount?: number;
    totalItemsCount?: number;
  };
  overviewMetrics?: {
    totalCollections: number;
    completionGlobal: number;
    mostComplete?: string;
    newest?: string;
    oldest?: string;
    leastComplete?: string;
    mostValuable?: string;
    rarest?: string;
    globalValue?: number;
  };
  condition?: string;
  acquisitionType?: string;
  grade?: number;
  location?: string;
  storageReference?: string;
  inventoryPrimaryImageUrl?: string;
  inventoryImages?: Array<{
    url: string;
    isPrimary?: boolean;
    sortOrder?: number;
    visibility?: 'PUBLIC' | 'OWNER_ONLY' | 'PRIVATE';
    source?: string;
  }>;
  notes?: string;
  specialCharacteristics?: string;
  purchasePrice?: number;
  askingPrice?: number;
  currency?: string;
  inBaul?: boolean;
  addedAt?: string | Date;
  lastViewedAt?: string | Date;
  market?: {
    averagePrice?: number;
    lastSalePrice?: number;
    minPrice?: number;
    maxPrice?: number;
    trends?: 'up' | 'down' | 'stable';
    activeListings?: number;
  };
  marketStatus?: {
    exchange?: boolean;
    sale?: boolean;
    auction?: boolean;
    salePrice?: number;
    auctionMinimum?: number;
  };
  marketType?: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';
  matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';
  highlight?: 'none' | 'gold' | 'orange';
  pulse?: boolean;
  exchangeOptions?: ShowcaseExchangeOption[];
  chainCandidates?: ShowcaseChainCandidate[];
  valueSummary?: {
    totalInnerValue?: number;
    marketMin?: number;
    marketAvg?: number;
    marketMax?: number;
  };
  attributes?: Record<string, any>;
  tags?: string[];
  rarity?: Rarity | string;
  visibility?: 'PUBLIC' | 'PRIVATE' | 'FRIENDS';
  nickname?: string;
  status?: UserAssetStatus;
  isFavorite?: boolean;
  year?: number;
  manufacturer?: string;
  type?: string;
  actions?: {
    addToCollection?: () => void | Promise<void>;
  };
}

/**
 * Modo de exploración (colecciones vs items)
 */
interface ExplorerMode {
  type: 'collections' | 'items';
  selectedCollectionId?: string;
  selectedCollectionName?: string;
  selectedCollectionItemsCount?: number;
}

/**
 * Context del Inspector
 */
interface InspectorContextType {
  inspectorData: InspectorData | null;
  setInspectorData: (data: InspectorData | null) => void;
  clearInspectorData: () => void;
  explorerMode: ExplorerMode;
  setExplorerMode: (mode: ExplorerMode) => void;
  suggestChange: (
    field: string,
    newValue: any,
    reason: string,
    options?: {
      EntityType?: GovernanceEntityType;
      TableName?: string;
      EntityId?: string;
      OldValue?: string;
      NewValueOverride?: string;
      Payload?: Record<string, unknown>;
    }
  ) => Promise<any>;
  onStatusUpdate?: (itemId: string, newStatus: UserAssetStatus) => void;
  updateInspectorField: (field: string, value: any) => void;
  setStatusUpdateCallback: (
    callback: ((itemId: string, newStatus: UserAssetStatus) => void) | undefined
  ) => void;
  navigateToCopy: (direction: 'prev' | 'next') => void;
}

const InspectorContext = createContext<InspectorContextType | undefined>(undefined);

/**
 * Provider del Inspector
 */
export function InspectorProvider({ children }: { children: ReactNode }) {
  const [inspectorData, setInspectorData] = useState<InspectorData | null>(null);
  const [explorerMode, setExplorerModeState] = useState<ExplorerMode>({ type: 'collections' });
  const [onStatusUpdate, setOnStatusUpdate] = useState<
    ((itemId: string, newStatus: UserAssetStatus) => void) | undefined
  >(undefined);

  const setExplorerMode = useCallback((mode: ExplorerMode) => {
    setExplorerModeState(mode);
  }, []);

  const updateInspectorField = useCallback((field: string, value: any) => {
    setInspectorData((prev) => {
      if (prev) {
        return { ...prev, [field]: value };
      }
      return prev;
    });
  }, []);

  const navigateToCopy = useCallback((direction: 'prev' | 'next') => {
    setInspectorData((prev) => {
      if (!prev || !prev.userItems || prev.userItems.length <= 1) return prev;

      const currentIndex = prev.activeCopyIndex || 0;
      const totalCopies = prev.userItems.length;
      let newIndex = currentIndex;

      if (direction === 'next') {
        newIndex = (currentIndex + 1) % totalCopies;
      } else {
        newIndex = currentIndex === 0 ? totalCopies - 1 : currentIndex - 1;
      }

      const selectedCopy = prev.userItems[newIndex];
      const completionPercentage = selectedCopy.completionPercentage ?? prev.stats?.completionPercentage ?? 0;
      const ownedItemsCount = selectedCopy.ownedItemsCount ?? prev.stats?.ownedItemsCount ?? 0;
      const totalItemsCount = selectedCopy.totalCount ?? ((prev.collection?.itemsCount ?? 0) + (prev.collection?.hasAlbum ? 1 : 0));

      return {
        ...prev,
        activeCopyIndex: newIndex,
        userCollectionId: selectedCopy.id,
        nickname: selectedCopy.nickname,
        condition: selectedCopy.condition,
        status: selectedCopy.status,
        stats: {
          ...prev.stats,
          completionPercentage,
          ownedItemsCount,
          totalItemsCount,
        },
        marketStatus: {
          exchange: selectedCopy.status === UserAssetStatus.EXCHANGE,
          sale: selectedCopy.status === UserAssetStatus.SALE,
          auction: selectedCopy.status === UserAssetStatus.AUCTION,
          salePrice: (selectedCopy as any).askingPrice,
          auctionMinimum: (selectedCopy as any).minimumPrice || (selectedCopy as any).auctionStartPrice,
        },
      };
    });
  }, []);

  const clearInspectorData = useCallback(() => {
    setInspectorData(null);
  }, []);

  const setStatusUpdateCallback = useCallback(
    (callback: ((itemId: string, newStatus: UserAssetStatus) => void) | undefined) => {
      setOnStatusUpdate(() => callback);
    },
    []
  );

  const suggestChange = useCallback(
    async (
      field: string,
      newValue: any,
      reason: string,
      options?: {
        EntityType?: GovernanceEntityType;
        TableName?: string;
        EntityId?: string;
        OldValue?: string;
        NewValueOverride?: string;
        Payload?: Record<string, unknown>;
      }
    ) => {
      const currentData = inspectorData;
      if (!currentData) {
        throw new Error('No item selected');
      }

      const kind = currentData.kind;
      const inferredEntityType: GovernanceEntityType =
        options?.EntityType ||
        (kind === 'my-collection' ||
        kind === 'collection' ||
        kind === 'collection-template' ||
        kind === 'showcase-collection' ||
        kind === 'public-showcase-collection'
          ? 'COLLECTION'
          : kind === 'item' || kind === 'showcase-item' || kind === 'public-showcase-item'
            ? 'ITEM'
            : 'ITEM');

      const inferredEntityId =
        options?.EntityId ||
        currentData.collection?.id ||
        currentData.itemId ||
        currentData.id;

      if (!inferredEntityId) {
        throw new Error('No entity id available for suggestion');
      }

      const inferredTableName =
        options?.TableName ||
        (inferredEntityType === 'COLLECTION'
          ? 'Collection'
          : inferredEntityType === 'ITEM'
            ? 'Item'
            : 'ItemVersion');

      const previousValueRaw = (currentData as any)[field];
      const oldValue = options?.OldValue ?? (
        previousValueRaw == null
          ? undefined
          : typeof previousValueRaw === 'string'
            ? previousValueRaw
            : JSON.stringify(previousValueRaw)
      );
      const nextValue = options?.NewValueOverride ?? (
        newValue == null
          ? undefined
          : typeof newValue === 'string'
            ? newValue
            : JSON.stringify(newValue)
      );

      try {
        const response = await governanceApi.createSuggestion({
          EntityType: inferredEntityType,
          TableName: inferredTableName,
          FieldName: field,
          EntityId: String(inferredEntityId),
          OldValue: oldValue,
          NewValue: nextValue,
          Payload: options?.Payload,
        });

        if (reason && reason.trim().length > 0) {
          console.info('Governance reason:', reason);
        }

        return response;
      } catch (error) {
        console.error('Error suggesting change:', error);
        throw error;
      }
    },
    [inspectorData]
  );

  return (
    <InspectorContext.Provider
      value={{
        inspectorData,
        setInspectorData,
        clearInspectorData,
        explorerMode,
        setExplorerMode,
        suggestChange,
        onStatusUpdate,
        updateInspectorField,
        setStatusUpdateCallback,
        navigateToCopy,
      }}
    >
      {children}
    </InspectorContext.Provider>
  );
}

/**
 * Hook para usar el Inspector
 */
export function useInspector() {
  const context = useContext(InspectorContext);
  if (context === undefined) {
    throw new Error('useInspector must be used within an InspectorProvider');
  }
  return context;
}
