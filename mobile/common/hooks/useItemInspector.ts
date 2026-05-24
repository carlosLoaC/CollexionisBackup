/**
 * useItemInspector
 *
 * Encapsulates ALL business logic for ItemInspector.
 * The component only renders — no mutation logic, no derived state.
 *
 * Architecture: Nazi-Engineering-Architecture (binding)
 *  - Accepts typed DisplayItem[] copies (never raw API responses)
 *  - All status mutations are IMMEDIATE (no deferred flush for status)
 *  - Text/numeric field edits flushed on modal close
 *  - Action gates enforce preconditions before enabling market buttons
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { inventoryApi, tradingApi, governanceApi, storageApi, wikiApi } from '@collexionis/lib';
import type { DisplayItem } from '@collexionis/lib/models';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { applyOverlay } from '@/utils/entity-overlay';
import { enqueueMutation } from '@/utils/mutation-outbox';
import { localFirst, clearLocalSnapshot } from '@/utils/local-first-cache';
import {
  ensureTokensForActivation,
} from '@/utils/wishlist-token-gate';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';

// ─── Constants ───────────────────────────────────────────────────────────────

export const ITEM_STATUS_OPTIONS = [
  'Active', 'ForSale', 'ForTrade', 'ForAuction', 'Trading', 'InWishlist', 'Inactive',
] as const;

export const ITEM_ACQUISITION_OPTIONS = [
  'Purchase', 'Trade', 'Gift', 'Reward', 'PackOpening', 'Inheritance', 'Promotion', 'ManualEntry',
] as const;

export const ITEM_CONDITION_OPTIONS = [
  'FactorySealed', 'Mint', 'NearMint', 'Excellent', 'VeryGood', 'Good', 'Fair', 'Poor', 'Damaged',
] as const;

const PRICE_PAID_REQUIRED_ACQUISITIONS = new Set<string>(['Purchase', 'PackOpening']);

// ─── Types ───────────────────────────────────────────────────────────────────

/**
 * Template item from catalog, potentially enriched with version data by the parent screen.
 * The parent (CollectionItems.tsx) adds itemVersionId, itemVersion etc. from the API response.
 */
export type TemplateItem = {
  id: string;
  name?: string | null;
  number?: string | number | null;
  imageUrl?: string | null;
  description?: string | null;
  rarity?: string | null;
  collectionId?: string | null;
  collectionName?: string | null;
  publisherName?: string | null;
  itemVersionId?: string | null;
  itemVersion?: {
    id?: string;
    versionName?: string;
    versionCode?: string;
    colorVariant?: string;
    finish?: string;
    gradingService?: string;
    gradeValue?: string;
    estimatedValue?: number;
    autographDetails?: string;
    serialNumberRange?: string;
  } | null;
  subset?: string | null;
  isChase?: boolean;
  isPromo?: boolean;
  isError?: boolean;
  slug?: string | null;
  collection?: { name?: string; year?: number } | null;
  // Wiki-aggregated stats (computed server-side by CatalogStatsService).
  // All optional because endpoints may omit them and aggregation may not
  // have run yet for a freshly created Item.
  marketPriceMin?: number | string | null;
  marketPriceMax?: number | string | null;
  marketPriceAvg?: number | string | null;
  marketPriceMedian?: number | string | null;
  marketPriceCount?: number | null;
  marketPriceCurrency?: string | null;
  lastTransactionPrice?: number | string | null;
  lastTransactionAt?: string | Date | null;
  lastTransactionCurrency?: string | null;
  totalOwners?: number | null;
  totalListings?: number | null;
  totalCopiesReported?: number | null;
  listingsForSaleCount?: number | null;
  listingsForTradeCount?: number | null;
  listingsForAuctionCount?: number | null;
  wishlistCount?: number | null;
  advisorTrackedCount?: number | null;
  listingsCreatedCount?: number | null;
  listingsRemovedCount?: number | null;
  closedListingsCount?: number | null;
  totalListingDurationSeconds?: number | string | null;
  firstListingAt?: string | Date | null;
  lastListingAt?: string | Date | null;
  firstDelistAt?: string | Date | null;
  lastDelistAt?: string | Date | null;
  salePrice?: number | string | null;
  auctionMinimum?: number | string | null;
  totalTransactionsCount?: number | null;
  totalVolumeTraded?: number | string | null;
  firstTransactionAt?: string | Date | null;
  rarityScore?: number | string | null;
};

/** Lightweight projection of a sibling ItemVersion for the inspector chip strip. */
export type SiblingVersion = {
  id: string;
  versionName: string;
  versionCode?: string;
  isCurrent: boolean;
  ownedCount: number;
  inWishlist: boolean;
};

export type ItemInspectorInput = {
  visible: boolean;
  item: TemplateItem | null;
  copies: DisplayItem[];
  selectedCopyId?: string | null;
  hydratingCopy?: boolean;
  collectionName?: string;
  wishlistEntryId?: string | null;
  wishlistTrackerEnabled?: boolean;
  wishlistAgentEnabled?: boolean;
  wishlistTargetId?: string;
  wishlistTargetType?: 'item' | 'itemVersion' | 'collection';
  onWishlistChanged?: (patch?: WishlistChangedPatch) => void;
  onCopyDeleted?: (copyId: string) => void;
  onClose: () => void;
};

export type WishlistChangedPatch =
  | { kind: 'removed'; wishlistId: string }
  | { kind: 'added'; wishlistId: string; trackerEnabled?: boolean; agentEnabled?: boolean }
  | { kind: 'updated'; wishlistId: string; trackerEnabled?: boolean; agentEnabled?: boolean };

export interface ItemInspectorHandle {
  // ── copy navigation ──────────────────────────────────────────────────────
  activeCopy: DisplayItem | null;
  copyIndex: number;
  hasMultipleCopies: boolean;
  cycleCopy: (dir: 'prev' | 'next') => void;

  // ── display derivations ──────────────────────────────────────────────────
  name: string;
  numberText: string;
  imageUrl: string | undefined;
  nickname: string;
  collectionName: string;
  effectiveStatus: string;
  isOwned: boolean;
  isHydratingCopy: boolean;

  // ── action gates ─────────────────────────────────────────────────────────
  /** True when condition is filled */
  hasBasicInventory: boolean;
  /** True when pricePaid > 0 OR currentEstimatedValue > 0 */
  hasValuation: boolean;
  /** True when at least one inventory image is uploaded */
  hasInventoryImage: boolean;
  /** True when location is filled */
  hasLocation: boolean;
  /** Ordered list of missing fields blocking market actions (empty when ready) */
  marketReadinessMissing: Array<'condition' | 'pricePaid' | 'currentEstimatedValue' | 'currency' | 'location' | 'inventoryImage'>;
  /** True when ALL required fields for any market listing are present */
  isMarketReady: boolean;
  /** Wiki-aggregated market stats for the underlying Item, normalised to numbers. */
  marketStats: {
    priceMin: number | null;
    priceMax: number | null;
    priceAvg: number | null;
    priceMedian: number | null;
    priceCount: number;
    priceCurrency: string | null;
    lastTransactionPrice: number | null;
    lastTransactionAt: string | null;
    lastTransactionCurrency: string | null;
    totalOwners: number | null;
    totalListings: number | null;
    totalCopiesReported: number | null;
    listingsForSaleCount: number | null;
    listingsForTradeCount: number | null;
    listingsForAuctionCount: number | null;
    wishlistCount: number | null;
    advisorTrackedCount: number | null;
    listingsCreatedCount: number | null;
    listingsRemovedCount: number | null;
    closedListingsCount: number | null;
    totalListingDurationSeconds: number | null;
    firstListingAt: string | null;
    lastListingAt: string | null;
    firstDelistAt: string | null;
    lastDelistAt: string | null;
    salePrice: number | null;
    auctionMinimum: number | null;
    totalTransactionsCount: number | null;
    totalVolumeTraded: number | null;
    firstTransactionAt: string | null;
    rarityScore: number | null;
    rarityLabel: string | null;
  };
  canForTrade: boolean;
  canForSale: boolean;
  canForAuction: boolean;

  // ── loading / error ──────────────────────────────────────────────────────
  isLoading: boolean;
  actionError: string | null;
  setActionError: (v: string | null) => void;

  // ── status mutation (immediate) ──────────────────────────────────────────
  updateStatus: (next: string) => Promise<void>;

  // ── inventory draft editing ──────────────────────────────────────────────
  inventoryDrafts: Record<string, string>;
  editingField: string | null;
  editValue: string;
  openInventoryEnum: string | null;
  setEditValue: (v: string) => void;
  setOpenInventoryEnum: (v: string | null) => void;
  startEdit: (field: string, current: unknown) => void;
  commitEdit: (field: string) => void;
  commitEnum: (field: string, value: string) => void;

  // ── template suggestions ─────────────────────────────────────────────────
  templateDrafts: Record<string, string>;
  templateEntityId: string;
  templateEntityType: string;
  templateTableName: string;
  templateEntityVersionId: string | null;
  templateEditingField: string | null;
  templateEditValue: string;
  setTemplateEditValue: (v: string) => void;
  startTemplateEdit: (field: string, current: unknown) => void;
  commitTemplateSuggestion: (field: string, next: string) => Promise<void>;

  // ── wishlist ─────────────────────────────────────────────────────────────
  wishlistEntryId: string | null;
  wishlistTrackerEnabled: boolean;
  wishlistAgentEnabled: boolean;
  isWishlistMode: boolean;
  addToWishlist: () => Promise<void>;
  removeFromWishlist: () => Promise<void>;
  toggleWishlistTracker: () => Promise<void>;
  toggleWishlistAgent: () => Promise<void>;

  // ── sibling versions ("centro de control") ───────────────────────────────
  /** Other ItemVersions of the same Item (incl. current, marked isCurrent). */
  siblingVersions: SiblingVersion[];
  siblingVersionsLoading: boolean;
  /** Pending sibling versionId while a wishlist toggle is in flight. */
  siblingVersionPending: string | null;
  /** Add or remove a sibling (non-current) version from the user's wishlist. */
  toggleSiblingVersionWishlist: (versionId: string) => Promise<void>;

  // ── images ───────────────────────────────────────────────────────────────
  inventoryImages: string[];
  localImageUrl: string | undefined;
  setLocalImageUrl: (url: string | undefined) => void;
  headerMenuOpen: boolean;
  setHeaderMenuOpen: (v: boolean) => void;
  viewerInventoryMenuOpen: boolean;
  setViewerInventoryMenuOpen: (v: boolean) => void;
  viewerSuggestMenuOpen: boolean;
  setViewerSuggestMenuOpen: (v: boolean) => void;
  uploadingInventoryImage: boolean;
  uploadingSuggestedImage: boolean;
  pickAndUploadInventoryImage: (source: 'library' | 'camera') => Promise<void>;
  pickAndUploadSuggestedImage: (source: 'library' | 'camera') => Promise<void>;
  suggestUrlAsCover: (url: string) => Promise<void>;
  setInventoryPrimary: (url: string) => Promise<void>;
  removeInventoryImage: (url: string) => Promise<void>;

  // ── delete ───────────────────────────────────────────────────────────────
  isDeleting: boolean;
  deleteConfirmVisible: boolean;
  setDeleteConfirmVisible: (v: boolean) => void;
  deleteItem: () => Promise<void>;

  // ── close ────────────────────────────────────────────────────────────────
  /** True while flush + API confirmation is in progress (blocks inspector UI on close). */
  isSyncing: boolean;
  handleClose: () => Promise<void>;
}

// ─── Internal helpers ────────────────────────────────────────────────────────

function toPositiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractImageUrls(source: unknown): string[] {
  if (!source) return [];
  if (Array.isArray(source)) {
    return source.flatMap((e) => {
      if (typeof e === 'string' && e.trim()) return [e.trim()];
      if (e && typeof e === 'object') {
        const record = e as Record<string, unknown>;
        const rawUrl =
          record.url
          ?? record.Url
          ?? record.publicUrl
          ?? record.PublicUrl
          ?? record.signedUrl
          ?? record.SignedUrl;
        const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
        return url ? [url] : [];
      }
      return [];
    });
  }
  if (typeof source === 'string') {
    const raw = source.trim();
    if (!raw) return [];
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) return p.filter((e): e is string => typeof e === 'string' && !!e.trim()).map((e) => e.trim());
      if (Array.isArray(p?.images)) return (p.images as unknown[]).filter((e): e is string => typeof e === 'string' && !!(e as string).trim()).map((e: string) => e.trim());
    } catch { /* fallback */ }
    return raw.split(/[\n,]/).map((e) => e.trim()).filter(Boolean);
  }
  return [];
}

function buildInventoryImageInputs(images: string[]) {
  return images.map((url, i) => ({
    url,
    isPrimary: i === 0,
    sortOrder: i,
    visibility: 'OWNER_ONLY' as const,
  }));
}

function buildCatalogImageSuggestionPayload(url: string) {
  return { catalogImages: [{ url, isPrimary: true, sortOrder: 0, source: 'collector_suggestion' }] };
}

function normalizeGovernanceValue(value?: string | null): string {
  return String(value ?? '').trim() || 'none';
}

// ─── Inspector offline flush queue ───────────────────────────────────────────

const INSPECTOR_QUEUE_KEY = '@collexionis_inspector_flush_queue';

type InspectorQueueEntry = {
  copyId: string;
  payload: Record<string, unknown>;
  timestamp: number;
};

async function enqueueInspectorFlush(entry: InspectorQueueEntry): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(INSPECTOR_QUEUE_KEY);
    const queue: InspectorQueueEntry[] = raw ? (JSON.parse(raw) as InspectorQueueEntry[]) : [];
    queue.push(entry);
    await AsyncStorage.setItem(INSPECTOR_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Storage write failure is non-blocking.
  }
}

export async function drainInspectorQueue(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(INSPECTOR_QUEUE_KEY);
    if (!raw) return;
    const queue: InspectorQueueEntry[] = JSON.parse(raw) as InspectorQueueEntry[];
    if (!queue.length) return;
    const remaining: InspectorQueueEntry[] = [];
    for (const entry of queue) {
      try {
        await inventoryApi.updateInventoryItem(entry.copyId, entry.payload as any);
        emitInventoryRefresh('items');
        emitInventoryRefresh('wishlist');
      } catch {
        remaining.push(entry);
      }
    }
    if (remaining.length === 0) {
      await AsyncStorage.removeItem(INSPECTOR_QUEUE_KEY);
    } else {
      await AsyncStorage.setItem(INSPECTOR_QUEUE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Queue drain failure is non-blocking.
  }
}

function buildInventoryFlushPayload(
  drafts: Record<string, string>,
  initial: Record<string, string>,
): Record<string, unknown> {
  const draftToContractKey: Record<string, string> = {
    acquisitionType: 'AcquisitionType',
    condition: 'Condition',
    nickname: 'Nickname',
    pricePaid: 'PricePaid',
    currency: 'Currency',
    currentEstimatedValue: 'CurrentEstimatedValue',
    location: 'Location',
    storageReference: 'StorageReference',
    notes: 'Notes',
    specialCharacteristics: 'SpecialCharacteristics',
  };
  const payload: Record<string, unknown> = {};
  const changed = Object.entries(drafts).filter(
    ([key, value]) => (initial[key] ?? '') !== (value ?? ''),
  );
  for (const [key, value] of changed) {
    if (key === 'status') continue;
    const contractKey = draftToContractKey[key];
    if (!contractKey) continue;
    if (key === 'pricePaid' || key === 'currentEstimatedValue') {
      payload[contractKey] = value === '' ? undefined : Number(value);
    } else {
      payload[contractKey] = value === '' ? undefined : value;
    }
  }
  return payload;
}

async function flushCopyInventory(
  copyId: string,
  drafts: Record<string, string>,
  initial: Record<string, string>,
): Promise<void> {
  if (!copyId) return;
  const payload = buildInventoryFlushPayload(drafts, initial);
  if (Object.keys(payload).length === 0) return;
  // Hand off to the durable outbox: it persists, retries with exponential
  // backoff, coalesces duplicate patches per (kind, target), and emits
  // refresh events on success via its handler.
  await enqueueMutation('user_item.update', copyId, payload);
  emitInventoryRefresh('items');
  emitInventoryRefresh('wishlist');
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useItemInspector(input: ItemInspectorInput): ItemInspectorHandle {
  const {
    visible,
    item,
    copies,
    selectedCopyId,
    hydratingCopy,
    collectionName: collectionNameProp,
    wishlistEntryId: wishlistEntryIdProp,
    wishlistTrackerEnabled: wishlistTrackerEnabledProp,
    wishlistAgentEnabled: wishlistAgentEnabledProp,
    wishlistTargetId: wishlistTargetIdProp,
    wishlistTargetType: wishlistTargetTypeProp,
    onWishlistChanged,
    onCopyDeleted,
    onClose,
  } = input;

  const { user, actorId } = useAuth();
  const { t } = useI18n();

  // ── state ─────────────────────────────────────────────────────────────────
  const [copyIndex, setCopyIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [wishlistEntryIdState, setWishlistEntryIdState] = useState<string | null>(null);
  const [wishlistTrackerEnabledState, setWishlistTrackerEnabledState] = useState(false);
  const [wishlistAgentEnabledState, setWishlistAgentEnabledState] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [viewerInventoryMenuOpen, setViewerInventoryMenuOpen] = useState(false);
  const [viewerSuggestMenuOpen, setViewerSuggestMenuOpen] = useState(false);
  const [uploadingInventoryImage, setUploadingInventoryImage] = useState(false);
  const [uploadingSuggestedImage, setUploadingSuggestedImage] = useState(false);
  const [inventoryImages, setInventoryImages] = useState<string[]>([]);
  const [localImageUrl, setLocalImageUrl] = useState<string | undefined>(undefined);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [statusOverride, setStatusOverride] = useState<string | null>(null);
  const [inventoryDrafts, setInventoryDrafts] = useState<Record<string, string>>({});
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [openInventoryEnum, setOpenInventoryEnum] = useState<string | null>(null);
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, string>>({});
  const [templateEditingField, setTemplateEditingField] = useState<string | null>(null);
  const [templateEditValue, setTemplateEditValue] = useState('');

  // ── sibling versions ("centro de control") ───────────────────────────────
  const [siblingVersions, setSiblingVersions] = useState<SiblingVersion[]>([]);
  const [siblingVersionsLoading, setSiblingVersionsLoading] = useState(false);
  const [siblingOwnedByVersion, setSiblingOwnedByVersion] = useState<Record<string, number>>({});
  const [siblingWishlistByVersion, setSiblingWishlistByVersion] = useState<Record<string, string>>({});
  const [siblingVersionPending, setSiblingVersionPending] = useState<string | null>(null);

  // ── refs ──────────────────────────────────────────────────────────────────
  const isFlushingRef = useRef(false);
  const prevVisibleRef = useRef(false);
  const initialInventoryRef = useRef<Record<string, string>>({});
  const initialTemplateRef = useRef<Record<string, string>>({});
  const templateSuggestionInFlightRef = useRef<Record<string, string>>({});
  // Refs forwarding to flush callbacks defined later — used by `cycleCopy`
  // (declared before those callbacks) to avoid TDZ on focus-change flushes.
  const flushPendingChangesRef = useRef<((draftsOverride?: Record<string, string>) => Promise<void>) | null>(null);
  const flushTemplateSuggestionsRef = useRef<(() => Promise<void>) | null>(null);
  const localImageCopyIdRef = useRef<string | null>(null);
  const inventoryImageCopyIdRef = useRef<string | null>(null);
  // Tracks the previous copy ID to detect genuine copy switches vs hydration re-renders.
  const prevCopyIdRef = useRef<string | null>(null);
  // Always mirrors the latest user-edited drafts + their initial snapshot for flush-on-copy-change.
  const latestDraftSnapshotRef = useRef<{
    copyId: string;
    drafts: Record<string, string>;
    initial: Record<string, string>;
  }>({ copyId: '', drafts: {}, initial: {} });
  // Tracks template fields staged locally but not yet submitted to governance API.
  const pendingTemplateSuggestionsRef = useRef<Record<string, { oldValue: string; newValue: string }>>({});
  // Per-copy cache of the last drafts the user committed locally. Survives
  // parent re-hydration cycles, so navigating copy1 -> copy2 -> copy1 keeps
  // copy1's edits visible even before the parent's `copies` array refreshes.
  const lastSuccessfulFlushRef = useRef<Map<string, Record<string, string>>>(new Map());

  // Always trust parent copies source-of-truth to avoid stale ghost copies.
  // Ordered oldest-first by acquisition (createdAt) so the copy navigator
  // always shows copies in the same deterministic order regardless of how
  // the backend serialized them.
  const resolvedCopies = useMemo(() => {
    if (!Array.isArray(copies) || copies.length <= 1) return copies;
    const ts = (c: DisplayItem): number => {
      const raw = (c as any)?.createdAt;
      if (!raw) return Number.MAX_SAFE_INTEGER;
      const d = raw instanceof Date ? raw : new Date(raw);
      const n = d.getTime();
      return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
    };
    return [...copies].sort((a, b) => {
      const da = ts(a);
      const db = ts(b);
      if (da !== db) return da - db;
      // Stable secondary key so equal timestamps don't shuffle between renders.
      return String(a?.Id || '').localeCompare(String(b?.Id || ''));
    });
  }, [copies]);

  const activeCopy = resolvedCopies[copyIndex] ?? null;
  const hasMultipleCopies = resolvedCopies.length > 1;
  const isOwned = resolvedCopies.length > 0;

  // ── display derivations ───────────────────────────────────────────────────
  const templateItem = activeCopy?.Item ?? null;
  const numberText = String(templateItem?.Number ?? item?.number ?? '').trim();
  const resolvedName = String(templateItem?.Name ?? item?.name ?? '').trim();
  const name = resolvedName || (numberText ? `Item ${numberText}` : 'Item');
  const imageUrl =
    localImageUrl ||
    (activeCopy as any)?.inventoryPrimaryImageUrl ||
    (activeCopy as any)?.InventoryPrimaryImageUrl ||
    inventoryImages[0] ||
    (activeCopy as any)?.Item?.ImageUrl ||
    item?.imageUrl;
  const nickname = inventoryDrafts.nickname || activeCopy?.Nickname || '';
  const collectionName =
    collectionNameProp ||
    (templateItem?.Collection?.Name as string | undefined) ||
    (item?.collection?.name as string | undefined) ||
    '';
  const effectiveStatus = statusOverride || activeCopy?.Status || 'Active';

  // ── template metadata (for governance suggestions) ────────────────────────
  const templateEntityVersionId = item?.itemVersionId ?? null;
  const templateEntityType = templateEntityVersionId ? 'ITEM_VERSION' : 'ITEM';
  const templateTableName = templateEntityVersionId ? 'ItemVersion' : 'Item';
  const templateEntityId = String(templateEntityVersionId || activeCopy?.ItemId || item?.id || '');

  // ── action gates ──────────────────────────────────────────────────────────
  const effectiveCondition = inventoryDrafts.condition || activeCopy?.Condition || '';
  const normalizedCondition = String(effectiveCondition || '').trim();
  const hasCondition = Boolean(normalizedCondition && normalizedCondition !== 'None');
  const effectiveAcquisitionType = inventoryDrafts.acquisitionType || activeCopy?.AcquisitionType || '';
  const effectiveLocation = (inventoryDrafts.location || activeCopy?.Location || '').toString().trim();
  const effectiveCurrency = (inventoryDrafts.currency || activeCopy?.Currency || '').toString().trim();
  const effectivePricePaid = toPositiveNumber(inventoryDrafts.pricePaid !== '' ? inventoryDrafts.pricePaid : activeCopy?.PricePaid);
  const effectiveEstimatedValue = toPositiveNumber(inventoryDrafts.currentEstimatedValue !== '' ? inventoryDrafts.currentEstimatedValue : activeCopy?.CurrentEstimatedValue);
  const hasBasicInventory = hasCondition;
  const hasValuation = Boolean(effectivePricePaid || effectiveEstimatedValue);
  const hasInventoryImage = inventoryImages.length > 0;
  const hasLocation = effectiveLocation.length > 0;
  const requiresPricePaid = PRICE_PAID_REQUIRED_ACQUISITIONS.has(String(effectiveAcquisitionType || '').trim());

  // Strict market-readiness for item listings.
  // Condition is mandatory; pricePaid is mandatory only for acquisition modes
  // that imply a paid flow (e.g. Purchase, PackOpening).
  const marketReadinessMissing: ItemInspectorHandle['marketReadinessMissing'] = [];
  if (!hasCondition) marketReadinessMissing.push('condition');
  if (requiresPricePaid && !effectivePricePaid) marketReadinessMissing.push('pricePaid');
  if (!effectiveEstimatedValue) marketReadinessMissing.push('currentEstimatedValue');
  if (!effectiveCurrency) marketReadinessMissing.push('currency');
  if (!hasLocation) marketReadinessMissing.push('location');
  if (!hasInventoryImage) marketReadinessMissing.push('inventoryImage');
  const isMarketReady = isOwned && marketReadinessMissing.length === 0;

  const canForTrade = isMarketReady;
  const canForSale = isMarketReady;
  const canForAuction = isMarketReady;
  const isHydratingCopy = Boolean(hydratingCopy && isOwned && !activeCopy?.Id);
  const isWishlistMode = !isOwned && Boolean(wishlistEntryIdState || wishlistEntryIdProp);

  // ── copy navigation ───────────────────────────────────────────────────────
  // Honor selectedCopyId / resolvedCopies ONLY on visibility open. After the
  // inspector is open, the user owns the index via cycleCopy(); any parent
  // refresh (e.g. after a flush emits inventoryRefresh) must NOT yank the
  // user back to copy 0 — that's the bounce-back bug that was making edits
  // appear "lost" when the user navigated forward.
  const copyIndexInitializedRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      copyIndexInitializedRef.current = false;
      return;
    }
    if (copyIndexInitializedRef.current) return;
    if (!resolvedCopies.length) {
      setCopyIndex(0);
      return;
    }
    if (selectedCopyId) {
      const idx = resolvedCopies.findIndex((c) => c.Id === String(selectedCopyId));
      setCopyIndex(idx >= 0 ? idx : 0);
    } else {
      setCopyIndex(0);
    }
    copyIndexInitializedRef.current = true;
  }, [resolvedCopies, selectedCopyId, visible]);

  // Keep copyIndex in range when resolvedCopies length shrinks (e.g. a copy
  // was deleted). Never advance silently — only clamp.
  useEffect(() => {
    if (!resolvedCopies.length) return;
    if (copyIndex >= resolvedCopies.length) {
      setCopyIndex(Math.max(0, resolvedCopies.length - 1));
    }
  }, [resolvedCopies.length, copyIndex]);

  const cycleCopy = useCallback((dir: 'prev' | 'next') => {
    if (!hasMultipleCopies) return;
    if (isSyncing) return;
    if (uploadingInventoryImage || uploadingSuggestedImage) {
      setActionError(t('inspectorMisc.galleryUploading'));
      return;
    }

    // Stage the in-progress inline editor into the drafts so the focus-change
    // flush includes whatever the user just typed (mirrors handleClose policy).
    const draftsAtSwitch = editingField
      ? { ...inventoryDrafts, [editingField]: editValue }
      : inventoryDrafts;
    if (editingField) {
      setInventoryDrafts(draftsAtSwitch);
      setEditingField(null);
    }
    // Stage any in-progress template edit too.
    if (templateEditingField) {
      const nextTemplateValue = String(templateEditValue ?? '');
      const previousValue = String(initialTemplateRef.current[templateEditingField] ?? '');
      setTemplateDrafts((prev) => ({ ...prev, [templateEditingField]: nextTemplateValue }));
      setTemplateEditingField(null);
      setTemplateEditValue('');
      if (templateEntityId && previousValue !== nextTemplateValue) {
        pendingTemplateSuggestionsRef.current[templateEditingField] = {
          oldValue: previousValue,
          newValue: nextTemplateValue,
        };
      }
    }

    setIsSyncing(true);
    // Run the same persistence pipeline as handleClose so local + remote
    // state stay in sync on focus change between copies. Refs avoid TDZ on
    // flush callbacks defined later in the hook body.
    void (async () => {
      try {
        await flushPendingChangesRef.current?.(draftsAtSwitch);
        await flushTemplateSuggestionsRef.current?.();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t('inspectorMisc.inventoryCopyUpdateFailed'));
      } finally {
        setIsSyncing(false);
        setCopyIndex((prev) => {
          const next = dir === 'next' ? prev + 1 : prev - 1;
          return ((next % resolvedCopies.length) + resolvedCopies.length) % resolvedCopies.length;
        });
      }
    })();
  }, [
    hasMultipleCopies,
    isSyncing,
    uploadingInventoryImage,
    uploadingSuggestedImage,
    editingField,
    inventoryDrafts,
    editValue,
    templateEditingField,
    templateEditValue,
    templateEntityId,
    resolvedCopies.length,
    t,
  ]);

  // ── init image state ──────────────────────────────────────────────────────
  useEffect(() => {
    const copyId = String(activeCopy?.Id || '');
    const resolved =
      (activeCopy as any)?.inventoryPrimaryImageUrl ||
      (activeCopy as any)?.InventoryPrimaryImageUrl ||
      (activeCopy as any)?.Item?.ImageUrl ||
      item?.imageUrl ||
      undefined;
    if (localImageCopyIdRef.current !== copyId) {
      localImageCopyIdRef.current = copyId;
      setLocalImageUrl(resolved);
      return;
    }
    // Keep freshly uploaded local image visible until server state catches up.
    setLocalImageUrl((prev) => prev || resolved);
  }, [
    activeCopy?.Id,
    (activeCopy as any)?.inventoryPrimaryImageUrl,
    (activeCopy as any)?.InventoryPrimaryImageUrl,
    (activeCopy as any)?.Item?.ImageUrl,
    item?.imageUrl,
  ]);

  useEffect(() => {
    const copyId = String(activeCopy?.Id || '');
    const imgs = Array.from(new Set([
      ...extractImageUrls((activeCopy as any)?.inventoryImages),
      ...extractImageUrls((activeCopy as any)?.InventoryImages),
      ...extractImageUrls((activeCopy as any)?.inventoryPrimaryImageUrl),
      ...extractImageUrls((activeCopy as any)?.InventoryPrimaryImageUrl),
    ]));

    setInventoryImages((prev) => {
      if (inventoryImageCopyIdRef.current !== copyId) {
        inventoryImageCopyIdRef.current = copyId;
        return imgs;
      }
      // Keep optimistic gallery while stale server snapshots are catching up.
      if (imgs.length === 0 && prev.length > 0) return prev;
      return imgs;
    });
  }, [
    activeCopy?.Id,
    (activeCopy as any)?.inventoryImages,
    (activeCopy as any)?.InventoryImages,
    (activeCopy as any)?.inventoryPrimaryImageUrl,
    (activeCopy as any)?.InventoryPrimaryImageUrl,
  ]);

  // ── init inventory drafts ─────────────────────────────────────────────────
  useEffect(() => {
    const newCopyId = String(activeCopy?.Id || '');
    const snapshot = latestDraftSnapshotRef.current;
    const isNewCopy = snapshot.copyId !== '' && snapshot.copyId !== newCopyId;

    if (isNewCopy) {
      // Flush the previous copy's pending changes before switching away (fire-and-forget).
      void flushCopyInventory(snapshot.copyId, snapshot.drafts, snapshot.initial);
      // Reset all per-copy UI state so nothing bleeds into the new copy.
      setActionError(null);
      setEditingField(null);
      setEditValue('');
      setOpenInventoryEnum(null);
      setDeleteConfirmVisible(false);
      setHeaderMenuOpen(false);
    }

    const asDraft = (v: unknown) => String(v ?? '').trim();
    const nextDrafts: Record<string, string> = {
      acquisitionType: asDraft(activeCopy?.AcquisitionType),
      condition: asDraft(activeCopy?.Condition),
      nickname: asDraft(activeCopy?.Nickname),
      pricePaid: activeCopy?.PricePaid != null ? String(activeCopy.PricePaid) : '',
      currency: asDraft(activeCopy?.Currency),
      currentEstimatedValue: activeCopy?.CurrentEstimatedValue != null ? String(activeCopy.CurrentEstimatedValue) : '',
      location: asDraft(activeCopy?.Location),
      storageReference: asDraft(activeCopy?.StorageReference as unknown as string),
      notes: asDraft(activeCopy?.Notes),
      specialCharacteristics: asDraft(activeCopy?.SpecialCharacteristics),
    };

    // If we previously flushed this copy locally, keep those drafts as
    // source-of-truth until parent hydration catches up. Per-copy map so
    // navigating copy1 -> copy2 -> copy1 still surfaces copy1's edits.
    const cachedDrafts = lastSuccessfulFlushRef.current.get(newCopyId);
    if (cachedDrafts) {
      Object.assign(nextDrafts, cachedDrafts);
    }

    if (!isNewCopy && snapshot.copyId === newCopyId) {
      // Same copy, hydration update — preserve any in-progress user edits.
      setInventoryDrafts((prev) => {
        const merged: Record<string, string> = { ...nextDrafts };
        for (const key of Object.keys(prev)) {
          if (prev[key] !== (initialInventoryRef.current[key] ?? '')) {
            merged[key] = prev[key];
          }
        }
        return merged;
      });
    } else {
      // New copy or first open — clean slate, no bleed from previous copy/item.
      setInventoryDrafts(nextDrafts);
      setOpenInventoryEnum(null);
      setEditingField(null);
    }

    initialInventoryRef.current = nextDrafts;
    prevCopyIdRef.current = newCopyId;
    latestDraftSnapshotRef.current = { copyId: newCopyId, drafts: nextDrafts, initial: nextDrafts };
  }, [activeCopy, copyIndex]);

  // Keep latestDraftSnapshotRef in sync with user edits between copy-switch events.
  useEffect(() => {
    const copyId = String(activeCopy?.Id || '');
    if (latestDraftSnapshotRef.current.copyId === copyId) {
      latestDraftSnapshotRef.current = { ...latestDraftSnapshotRef.current, drafts: inventoryDrafts };
    }
  }, [inventoryDrafts, activeCopy?.Id]);

  // Drain any queued inventory patches from previous sessions (offline resilience).
  useEffect(() => {
    void drainInspectorQueue();
  }, []);

  useEffect(() => {
    // Whenever server state changes, drop any temporary optimistic status.
    setStatusOverride(null);
  }, [activeCopy?.Id, activeCopy?.Status]);

  // ── init template drafts ──────────────────────────────────────────────────
  useEffect(() => {
    if (!item) return;
    // Flush any pending template suggestions for the previous item before switching.
    pendingTemplateSuggestionsRef.current = {};
    const iv = item.itemVersion;
    const asDraft = (v: unknown) => String(v ?? '').trim() || 'none';
    const nextDrafts: Record<string, string> = {
      name: asDraft(item.name),
      slug: asDraft(item.slug),
      number: asDraft(item.number),
      description: asDraft(item.description),
      imageUrl: asDraft(item.imageUrl),
      rarity: asDraft(item.rarity),
      subset: asDraft(item.subset),
      isChase: String(Boolean(item.isChase)),
      isPromo: String(Boolean(item.isPromo)),
      isError: String(Boolean(item.isError)),
      versionName: asDraft(iv?.versionName),
      versionCode: asDraft(iv?.versionCode),
      colorVariant: asDraft(iv?.colorVariant),
      finish: asDraft(iv?.finish),
      gradingService: asDraft(iv?.gradingService),
      gradeValue: asDraft(iv?.gradeValue),
      estimatedValue: asDraft(iv?.estimatedValue),
      autographDetails: asDraft(iv?.autographDetails),
      serialNumberRange: asDraft(iv?.serialNumberRange),
    };
    setTemplateDrafts(nextDrafts);
    initialTemplateRef.current = nextDrafts;
    setTemplateEditingField(null);
  }, [item]);

  // ── wishlist state hydration ──────────────────────────────────────────────
  useEffect(() => {
    if (!visible || isOwned) return;
    const userId = actorId || user?.id;
    if (!userId) return;
    let cancelled = false;

    const hydrate = async () => {
      if (wishlistEntryIdProp) {
        if (!cancelled) {
          setWishlistEntryIdState(String(wishlistEntryIdProp));
          setWishlistTrackerEnabledState(Boolean(wishlistTrackerEnabledProp));
          setWishlistAgentEnabledState(Boolean(wishlistAgentEnabledProp));
        }
        return;
      }
      const targetId = wishlistTargetIdProp || (templateEntityVersionId ? String(templateEntityVersionId) : item?.id || '');
      const targetType: 'item' | 'itemVersion' | 'collection' = wishlistTargetTypeProp || (templateEntityVersionId ? 'itemVersion' : 'item');
      if (!targetId) return;
      try {
        const check = await tradingApi.checkWishlistTarget(userId, targetType, targetId);
        if (!check?.inWishlist) {
          if (!cancelled) { setWishlistEntryIdState(null); setWishlistTrackerEnabledState(false); setWishlistAgentEnabledState(false); }
          return;
        }
        const rows = await localFirst<unknown[]>({
          key: `@trading/wishlistEntries:${userId}`,
          fetcher: () => tradingApi.getMyWishlistEntries(userId) as Promise<unknown[]>,
          staleMs: 10 * 60_000,
        });
        const normalizedType =
          targetType === 'itemVersion'
            ? 'ITEM_VERSION'
            : targetType === 'collection'
              ? 'COLLECTION'
              : 'ITEM';
        const entry = rows.find((r: unknown) => {
          const row = r as { targetType?: string; targetId?: string };
          return String(row?.targetType || '').toUpperCase() === normalizedType && row?.targetId === targetId;
        });
        if (!cancelled) {
          setWishlistEntryIdState(entry ? String((entry as { id: unknown }).id) : null);
          setWishlistTrackerEnabledState(Boolean((entry as { trackerEnabled?: boolean })?.trackerEnabled));
          const ag = entry as { trackerAllowAutoBid?: boolean; trackerAllowAutoPurchase?: boolean; trackerAllowAutoTrade?: boolean } | undefined;
          setWishlistAgentEnabledState(Boolean(ag?.trackerAllowAutoBid || ag?.trackerAllowAutoPurchase || ag?.trackerAllowAutoTrade));
        }
      } catch {
        if (!cancelled) { setWishlistEntryIdState(null); setWishlistTrackerEnabledState(false); setWishlistAgentEnabledState(false); }
      }
    };

    void hydrate();
    return () => { cancelled = true; };
  }, [visible, isOwned, wishlistEntryIdProp, wishlistTrackerEnabledProp, wishlistAgentEnabledProp, wishlistTargetIdProp, wishlistTargetTypeProp, item?.id, actorId, user?.id, templateEntityVersionId]);

  // ── flush pending text edits on close ────────────────────────────────────
  // Serialize concurrent flushes via a Promise queue so we never silently
  // drop a flush request (the previous `if (isFlushingRef.current) return`
  // was the data-loss culprit when the user tapped the cycle arrow while a
  // previous flush was still in flight).
  const flushQueueRef = useRef<Promise<void>>(Promise.resolve());
  const flushPendingChanges = useCallback(async (draftsOverride?: Record<string, string>) => {
    const run = async () => {
      isFlushingRef.current = true;
      try {
        const copyId = activeCopy?.Id;
        if (!copyId) return;
        // Prefer the override, then the synchronously-mirrored snapshot
        // (which captures any blur-committed value the closure missed), then
        // the closure value as last resort.
        const snapshotDrafts = latestDraftSnapshotRef.current.copyId === String(copyId)
          ? latestDraftSnapshotRef.current.drafts
          : null;
        const draftsToFlush = draftsOverride || snapshotDrafts || inventoryDrafts;
        const payload = buildInventoryFlushPayload(draftsToFlush, initialInventoryRef.current);
        if (Object.keys(payload).length > 0) {
          try {
            await inventoryApi.updateInventoryItem(String(copyId), payload as any);
            emitInventoryRefresh('items');
            emitInventoryRefresh('wishlist');
          } catch (error) {
            // Keep offline resilience, but do not hide persistence failures on close.
            await enqueueInspectorFlush({ copyId: String(copyId), payload, timestamp: Date.now() });
            throw error;
          }
        }
        // Mark as synced so next flush has a clean baseline.
        initialInventoryRef.current = { ...draftsToFlush };
        latestDraftSnapshotRef.current = { copyId: String(copyId), drafts: draftsToFlush, initial: draftsToFlush };
        // Cache per-copy so revisiting this copy preserves the user's edits
        // locally even if the parent's copies prop hasn't re-hydrated yet.
        lastSuccessfulFlushRef.current.set(String(copyId), { ...draftsToFlush });
      } finally {
        isFlushingRef.current = false;
      }
    };
    // Chain onto the queue; swallow prior failures so a previous error does
    // not poison subsequent flushes, but rethrow this run's error to caller.
    const chained = flushQueueRef.current.catch(() => undefined).then(run);
    flushQueueRef.current = chained.catch(() => undefined);
    return chained;
  }, [activeCopy?.Id, inventoryDrafts]);

  // ── flush pending template suggestions ───────────────────────────────────
  const flushTemplateSuggestions = useCallback(async () => {
    const pending = pendingTemplateSuggestionsRef.current;
    const entries = Object.entries(pending);
    if (!entries.length || !templateEntityId) return;
    for (const [fieldName, { oldValue, newValue }] of entries) {
      if (templateSuggestionInFlightRef.current[fieldName] === newValue) continue;
      templateSuggestionInFlightRef.current[fieldName] = newValue;
      try {
        await governanceApi.createSuggestion({
          EntityType: templateEntityType,
          TableName: templateTableName,
          FieldName: fieldName,
          EntityId: templateEntityId,
          OldValue: normalizeGovernanceValue(oldValue),
          NewValue: normalizeGovernanceValue(newValue),
        });
        initialTemplateRef.current = { ...initialTemplateRef.current, [fieldName]: newValue };
        delete pendingTemplateSuggestionsRef.current[fieldName];
      } catch {
        // Best-effort — suggestion survives in pendingTemplateSuggestionsRef for the session.
      } finally {
        if (templateSuggestionInFlightRef.current[fieldName] === newValue) {
          delete templateSuggestionInFlightRef.current[fieldName];
        }
      }
    }
  }, [templateEntityId, templateEntityType, templateTableName]);

  // Keep the cycleCopy refs pointing at the latest flush callbacks so the
  // focus-change persistence pipeline always uses up-to-date closures.
  flushPendingChangesRef.current = flushPendingChanges;
  flushTemplateSuggestionsRef.current = flushTemplateSuggestions;

  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    if (wasVisible && !visible) {
      void flushPendingChanges();
      void flushTemplateSuggestions();
    }
    prevVisibleRef.current = visible;
  }, [visible, flushPendingChanges, flushTemplateSuggestions]);

  const handleClose = useCallback(async () => {
    if (isSyncing) return;
    if (uploadingInventoryImage || uploadingSuggestedImage) {
      setActionError(t('inspectorMisc.galleryUploading'));
      return;
    }

    // Ensure the currently focused inline editor is included in the close flush.
    const draftsAtClose = editingField
      ? { ...inventoryDrafts, [editingField]: editValue }
      : inventoryDrafts;
    if (editingField) {
      setInventoryDrafts(draftsAtClose);
      setEditingField(null);
    }

    // Stage any in-progress template edit so close always flushes "everything".
    if (templateEditingField) {
      const nextTemplateValue = String(templateEditValue ?? '');
      const previousValue = String(initialTemplateRef.current[templateEditingField] ?? '');
      setTemplateDrafts((prev) => ({ ...prev, [templateEditingField]: nextTemplateValue }));
      setTemplateEditingField(null);
      setTemplateEditValue('');
      if (templateEntityId && previousValue !== nextTemplateValue) {
        pendingTemplateSuggestionsRef.current[templateEditingField] = {
          oldValue: previousValue,
          newValue: nextTemplateValue,
        };
      }
    }

    setIsSyncing(true);
    try {
      await flushPendingChanges(draftsAtClose);
      await flushTemplateSuggestions();
      // NOTE: parent `onClose` is intentionally NOT called here. The inspector
      // shell drives the unmount lifecycle: it kicks off this flush at the
      // start of the close animation and invokes `onClose` only after the
      // animation finishes, to avoid blanking the modal content mid-animation
      // (ghost-inspector flicker).
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.inventoryCopyUpdateFailed'));
    } finally {
      setIsSyncing(false);
    }
  }, [
    isSyncing,
    uploadingInventoryImage,
    uploadingSuggestedImage,
    editingField,
    inventoryDrafts,
    editValue,
    templateEditingField,
    templateEditValue,
    templateEntityId,
    flushPendingChanges,
    flushTemplateSuggestions,
    onClose,
    t,
  ]);

  // ── status mutation (IMMEDIATE — no deferred flush) ───────────────────────
  const updateStatus = useCallback(async (nextStatus: string) => {
    if (nextStatus === 'ForTrade' && !canForTrade) {
      setActionError(t('inspectorMisc.marketTradeRequirements'));
      return;
    }
    if ((nextStatus === 'ForSale' || nextStatus === 'ForAuction') && !canForSale) {
      setActionError(t('inspectorMisc.marketSaleAuctionRequirements'));
      return;
    }
    const copyId = activeCopy?.Id;
    if (!copyId) {
      setActionError(t('inspectorMisc.copyResolutionFailed'));
      return;
    }
    if (isFlushingRef.current) return;
    setActionError(null);
    // Optimistic UI for status without making it manually editable.
    setStatusOverride(nextStatus);
    isFlushingRef.current = true;
    try {
      setIsLoading(true);
      await inventoryApi.updateInventoryItem(copyId, { Status: nextStatus });
      emitInventoryRefresh('items');
      emitInventoryRefresh('wishlist');
    } catch (err) {
      const message = err instanceof Error ? err.message : t('inspectorMisc.marketStatusUpdateFailed');
      setActionError(message);
      setStatusOverride(null);
    } finally {
      setIsLoading(false);
      isFlushingRef.current = false;
    }
  }, [activeCopy?.Id, canForTrade, canForSale]);

  // ── inventory draft editing ───────────────────────────────────────────────
  const startEdit = useCallback((field: string, current: unknown) => {
    setEditingField(field);
    setEditValue(String(current ?? ''));
  }, []);

  const activeCopyId = String(activeCopy?.Id || '');

  // Local-first commit: apply overlay so every list/banner that observes
  // this entity re-renders with the new value INSTANTLY. The network PATCH
  // is intentionally NOT fired per-field — it is consolidated and sent only
  // on (a) inspector close, (b) copy switch, (c) inspector hide. This avoids
  // "consumo hormiga" of one PATCH per keystroke/blur.
  const commitFieldLocal = useCallback((field: string, value: string) => {
    if (!activeCopyId) return;
    const initial = initialInventoryRef.current[field] ?? '';
    if (initial === value) return;
    const isNumeric = field === 'pricePaid' || field === 'currentEstimatedValue';
    const overlayValue: unknown = isNumeric
      ? (value === '' ? undefined : Number(value))
      : (value === '' ? undefined : value);
    applyOverlay('user_item', activeCopyId, { [field]: overlayValue });
    // No enqueueMutation here — flushPendingChanges() on close / copy switch
    // sends a single PATCH with the full accumulated diff.
  }, [activeCopyId]);

  const commitEdit = useCallback((field: string) => {
    setInventoryDrafts((prev) => ({ ...prev, [field]: editValue }));
    commitFieldLocal(field, editValue);
    setEditingField(null);
  }, [editValue, commitFieldLocal]);

  const commitEnum = useCallback((field: string, value: string) => {
    setInventoryDrafts((prev) => ({ ...prev, [field]: value }));
    commitFieldLocal(field, value);
    setOpenInventoryEnum(null);
  }, [commitFieldLocal]);

  // ── template suggestions ──────────────────────────────────────────────────
  const startTemplateEdit = useCallback((field: string, current: unknown) => {
    setTemplateEditingField(field);
    setTemplateEditValue(String(current ?? ''));
  }, []);

  const commitTemplateSuggestion = useCallback(async (fieldName: string, nextValueRaw: string) => {
    const nextValue = String(nextValueRaw ?? '');
    const previousValue = String(initialTemplateRef.current[fieldName] ?? '');
    setTemplateDrafts((prev) => ({ ...prev, [fieldName]: nextValue }));
    setTemplateEditingField(null);
    if (!templateEntityId || previousValue === nextValue) return;
    // Stage the suggestion locally — will be submitted in batch at inspector close / copy switch.
    pendingTemplateSuggestionsRef.current[fieldName] = { oldValue: previousValue, newValue: nextValue };
  }, [templateEntityId]);

  // ── wishlist mutations ────────────────────────────────────────────────────
  const resolveWishlistTarget = useCallback(() => {
    const targetId = wishlistTargetIdProp || (templateEntityVersionId ? String(templateEntityVersionId) : item?.id || '');
    const targetType: 'item' | 'itemVersion' | 'collection' = wishlistTargetTypeProp || (templateEntityVersionId ? 'itemVersion' : 'item');
    return { targetId, targetType };
  }, [wishlistTargetIdProp, wishlistTargetTypeProp, templateEntityVersionId, item?.id]);

  const addToWishlist = useCallback(async () => {
    if (isLoading || isOwned) return;
    const userId = actorId || user?.id;
    if (!userId) { setActionError(t('inspectorMisc.wishlistSignInRequired')); return; }
    const { targetId, targetType } = resolveWishlistTarget();
    if (!targetId) { setActionError(t('inspectorMisc.wishlistTargetResolutionFailed')); return; }
    try {
      setIsLoading(true);
      setActionError(null);
      const existing = await tradingApi.checkWishlistTarget(userId, targetType, targetId);
      let createdId: string | null = null;
      if (!existing?.inWishlist) {
        const created = await tradingApi.addTargetToWishlistEntry(userId, targetType, targetId);
        const wishlistId = (created as { id?: unknown })?.id;
        if (wishlistId) {
          createdId = String(wishlistId);
          await tradingApi.updateWishlistTracker(createdId, userId, { trackerEnabled: true });
          setWishlistEntryIdState(createdId);
          setWishlistTrackerEnabledState(true);
        }
      }
      onWishlistChanged?.(
        createdId
          ? { kind: 'added', wishlistId: createdId, trackerEnabled: true, agentEnabled: false }
          : undefined,
      );
      emitInventoryRefresh('items');
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistAddFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, isOwned, actorId, user?.id, resolveWishlistTarget, onWishlistChanged]);

  const removeFromWishlist = useCallback(async () => {
    if (isLoading) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) { setActionError(t('inspectorMisc.wishlistEntryMissing')); return; }
    try {
      setIsLoading(true);
      setActionError(null);
      await tradingApi.removeFromWishlist(entryId, userId);
      setWishlistEntryIdState(null);
      setWishlistTrackerEnabledState(false);
      onWishlistChanged?.({ kind: 'removed', wishlistId: entryId });
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistRemoveFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, actorId, user?.id, wishlistEntryIdState, onWishlistChanged]);

  const toggleWishlistTracker = useCallback(async () => {
    if (isLoading) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) { setActionError(t('inspectorMisc.wishlistEntryMissing')); return; }
    const next = !wishlistTrackerEnabledState;
    if (next) {
      const gate = await ensureTokensForActivation(userId, 'advisor', t);
      if (!gate.ok) return;
    }
    try {
      setIsLoading(true);
      setActionError(null);
      await tradingApi.updateWishlistTracker(entryId, userId, { trackerEnabled: next });
      setWishlistTrackerEnabledState(next);
      onWishlistChanged?.({ kind: 'updated', wishlistId: entryId, trackerEnabled: next });
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistTrackerFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, actorId, user?.id, wishlistEntryIdState, wishlistTrackerEnabledState, onWishlistChanged, t]);

  const toggleWishlistAgent = useCallback(async () => {
    if (isLoading) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) { setActionError(t('inspectorMisc.wishlistEntryMissing')); return; }
    const next = !wishlistAgentEnabledState;
    if (next) {
      const gate = await ensureTokensForActivation(userId, 'agent', t);
      if (!gate.ok) return;
    }
    try {
      setIsLoading(true);
      setActionError(null);
      await tradingApi.updateWishlistTracker(entryId, userId, {
        trackerAllowAutoBid: next,
        trackerAllowAutoPurchase: next,
        trackerAllowAutoTrade: next,
      });
      setWishlistAgentEnabledState(next);
      onWishlistChanged?.({ kind: 'updated', wishlistId: entryId, agentEnabled: next });
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistTrackerFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, actorId, user?.id, wishlistEntryIdState, wishlistAgentEnabledState, onWishlistChanged, t]);

  // ── sibling versions (centro de control) ──────────────────────────────────
  // Loads ALL ItemVersions for the current item plus the user's copies and
  // wishlist entries, so the inspector can render a chip strip with owned
  // markers and one-tap wishlist toggle for each non-owned version.
  const loadSiblingVersions = useCallback(async (rootItemId: string) => {
    const userId = actorId || user?.id;
    setSiblingVersionsLoading(true);
    try {
      const [versionsRes, copiesRes, wishlistRes] = await Promise.all([
        wikiApi.getItemVersions({ itemId: rootItemId, page: 1, limit: 80 }).catch(() => ({ items: [] as unknown[] })),
        userId ? inventoryApi.getUserItemsForItem(rootItemId).catch(() => [] as DisplayItem[]) : Promise.resolve([] as DisplayItem[]),
        userId ? localFirst<unknown[]>({
          key: `@trading/wishlistEntries:${userId}`,
          fetcher: () => tradingApi.getMyWishlistEntries(userId) as Promise<unknown[]>,
          staleMs: 10 * 60_000,
        }).catch(() => [] as unknown[]) : Promise.resolve([] as unknown[]),
      ]);

      const versions = Array.isArray((versionsRes as { items?: unknown[] })?.items)
        ? ((versionsRes as { items: unknown[] }).items)
        : [];

      const owned: Record<string, number> = {};
      for (const c of (copiesRes as DisplayItem[])) {
        const ver = (c as { itemVersionId?: string; ItemVersionId?: string })?.itemVersionId
          || (c as { itemVersionId?: string; ItemVersionId?: string })?.ItemVersionId;
        if (ver) owned[String(ver)] = (owned[String(ver)] || 0) + 1;
      }

      const wishMap: Record<string, string> = {};
      for (const entry of (wishlistRes as Array<Record<string, unknown>>)) {
        const targets = Array.isArray(entry?.targets) ? entry.targets : [];
        for (const t of targets as Array<Record<string, unknown>>) {
          const tt = String(t?.targetType || '').toLowerCase();
          if (tt !== 'itemversion') continue;
          const tid = String(t?.targetId || '').trim();
          if (!tid) continue;
          const eid = String((entry as { id?: unknown }).id || '').trim();
          if (eid) wishMap[tid] = eid;
        }
      }

      const projected: SiblingVersion[] = (versions as Array<Record<string, unknown>>).map((v) => {
        const id = String(v?.Id || v?.id || '').trim();
        return {
          id,
          versionName: String(v?.VersionName || v?.versionName || v?.Name || v?.name || '').trim() || 'Versión',
          versionCode: String(v?.VersionCode || v?.versionCode || '').trim() || undefined,
          isCurrent: !!templateEntityVersionId && id === String(templateEntityVersionId),
          ownedCount: owned[id] || 0,
          inWishlist: !!wishMap[id],
        };
      }).filter((s) => s.id);

      setSiblingVersions(projected);
      setSiblingOwnedByVersion(owned);
      setSiblingWishlistByVersion(wishMap);
    } catch {
      // Best-effort — chip strip simply hides on failure.
      setSiblingVersions([]);
      setSiblingOwnedByVersion({});
      setSiblingWishlistByVersion({});
    } finally {
      setSiblingVersionsLoading(false);
    }
  }, [actorId, user?.id, templateEntityVersionId]);

  useEffect(() => {
    if (!visible) return;
    const rootItemId = String(item?.id || activeCopy?.ItemId || '').trim();
    if (!rootItemId) {
      setSiblingVersions([]);
      return;
    }
    void loadSiblingVersions(rootItemId);
  }, [visible, item?.id, activeCopy?.ItemId, loadSiblingVersions]);

  const toggleSiblingVersionWishlist = useCallback(async (versionId: string) => {
    const vid = String(versionId || '').trim();
    if (!vid) return;
    const userId = actorId || user?.id;
    if (!userId) { setActionError(t('inspectorMisc.wishlistSignInRequired')); return; }
    if (siblingVersionPending) return;
    try {
      setSiblingVersionPending(vid);
      setActionError(null);
      const existingEntryId = siblingWishlistByVersion[vid];
      if (existingEntryId) {
        await tradingApi.removeFromWishlist(existingEntryId, userId);
        setSiblingWishlistByVersion((prev) => {
          const next = { ...prev };
          delete next[vid];
          return next;
        });
        setSiblingVersions((prev) => prev.map((s) => s.id === vid ? { ...s, inWishlist: false } : s));
      } else {
        const created = await tradingApi.addTargetToWishlistEntry(userId, 'itemVersion', vid);
        const eid = String((created as { id?: unknown })?.id || '').trim();
        if (eid) {
          await tradingApi.updateWishlistTracker(eid, userId, { trackerEnabled: true }).catch(() => undefined);
          setSiblingWishlistByVersion((prev) => ({ ...prev, [vid]: eid }));
        }
        setSiblingVersions((prev) => prev.map((s) => s.id === vid ? { ...s, inWishlist: true } : s));
      }
      onWishlistChanged?.();
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistUpdateFailed'));
    } finally {
      setSiblingVersionPending(null);
    }
  }, [actorId, user?.id, siblingVersionPending, siblingWishlistByVersion, onWishlistChanged]);

  // ── image upload ──────────────────────────────────────────────────────────
  const pickAndUploadInventoryImage = useCallback(async (source: 'library' | 'camera') => {
    const copyId = activeCopy?.Id;
    if (!copyId) { setActionError(t('inspectorMisc.inventoryCopyNotFound')); return; }
    const itemId = activeCopy?.ItemId || item?.id;
    if (!itemId) { setActionError(t('inspectorMisc.itemNotFoundForImage')); return; }
    setActionError(null);
    try {
      setUploadingInventoryImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error('Selector de imagen no disponible.');
      const permission = source === 'camera'
        ? await imagePicker.requestCameraPermissionsAsync()
        : await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error(source === 'camera' ? 'Se requiere permiso para la cámara.' : 'Se requiere permiso para acceder a fotos.');
      const result = source === 'camera'
        ? await imagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true })
        : await imagePicker.launchImageLibraryAsync({ mediaTypes: imagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error(t('inspectorMisc.selectedImageReadFailed'));
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'itemImage',
        EntityId: String(itemId),
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `item-inventory-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });
      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      const nextImages = Array.from(new Set([...inventoryImages, url]));
      await inventoryApi.updateInventoryItem(copyId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      // If item has no cover image yet, mirror first inventory image as cover suggestion.
      const hasTemplateCover = Boolean(String(templateDrafts.imageUrl || item?.imageUrl || '').trim());
      if (!hasTemplateCover && templateEntityId) {
        try {
          await governanceApi.createSuggestion({
            EntityType: templateEntityType,
            TableName: templateTableName,
            FieldName: 'catalogImages',
            EntityId: templateEntityId,
            OldValue: normalizeGovernanceValue(templateDrafts.imageUrl),
            NewValue: url,
            Payload: buildCatalogImageSuggestionPayload(url),
          });
        } catch {
          // Non-blocking: inventory image upload should still succeed.
        }
      }
      setInventoryImages(nextImages);
      inventoryImageCopyIdRef.current = String(copyId);
      localImageCopyIdRef.current = String(copyId);
      setLocalImageUrl(url);
      emitInventoryRefresh('items');
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageUploadFailed'));
    } finally {
      setUploadingInventoryImage(false);
    }
  }, [
    activeCopy?.Id,
    activeCopy?.ItemId,
    item?.id,
    item?.imageUrl,
    inventoryImages,
    templateDrafts.imageUrl,
    templateEntityId,
    templateEntityType,
    templateTableName,
  ]);

  // Reorders the inventory images list placing `url` first (primary). Persists
  // via the standard PATCH update — the backend sync deletes & recreates rows
  // with new IsPrimary/SortOrder values.
  const setInventoryPrimary = useCallback(async (url: string) => {
    const copyId = activeCopy?.Id;
    if (!copyId) return;
    if (!url || !inventoryImages.includes(url)) return;
    if (inventoryImages[0] === url) return; // already primary
    setActionError(null);
    const nextImages = [url, ...inventoryImages.filter((u) => u !== url)];
    // Optimistic update.
    setInventoryImages(nextImages);
    try {
      await inventoryApi.updateInventoryItem(copyId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      setLocalImageUrl(url);
      emitInventoryRefresh('items');
    } catch (err) {
      // Rollback.
      setInventoryImages(inventoryImages);
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imagePrimaryChangeFailed'));
    }
  }, [activeCopy?.Id, inventoryImages]);

  const removeInventoryImage = useCallback(async (url: string) => {
    const copyId = activeCopy?.Id;
    if (!copyId) return;
    const nextImages = inventoryImages.filter((u) => u !== url);
    if (nextImages.length === inventoryImages.length) return;
    setActionError(null);
    const previous = inventoryImages;
    setInventoryImages(nextImages);
    try {
      await inventoryApi.updateInventoryItem(copyId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      if (localImageUrl === url) setLocalImageUrl(nextImages[0]);
      emitInventoryRefresh('items');
    } catch (err) {
      setInventoryImages(previous);
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageRemoveFailed'));
    }
  }, [activeCopy?.Id, inventoryImages, localImageUrl]);

  const pickAndUploadSuggestedImage = useCallback(async (source: 'library' | 'camera') => {
    if (!templateEntityId) { setActionError(t('inspectorMisc.itemNotFoundForSuggestImage')); return; }
    setActionError(null);
    try {
      setUploadingSuggestedImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error('Selector de imagen no disponible.');
      const permission = source === 'camera'
        ? await imagePicker.requestCameraPermissionsAsync()
        : await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error(source === 'camera' ? 'Se requiere permiso para la cámara.' : 'Se requiere permiso para acceder a fotos.');
      const result = source === 'camera'
        ? await imagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true })
        : await imagePicker.launchImageLibraryAsync({ mediaTypes: imagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error(t('inspectorMisc.selectedImageReadFailed'));
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'itemImage',
        EntityId: templateEntityId,
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `item-template-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });
      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      await governanceApi.createSuggestion({
        EntityType: templateEntityType,
        TableName: templateTableName,
        FieldName: 'catalogImages',
        EntityId: templateEntityId,
        OldValue: normalizeGovernanceValue(templateDrafts.imageUrl),
        NewValue: url,
        Payload: buildCatalogImageSuggestionPayload(url),
      });
      setTemplateDrafts((prev) => ({ ...prev, imageUrl: url }));
      initialTemplateRef.current = { ...initialTemplateRef.current, imageUrl: url };
      setLocalImageUrl(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageSuggestFailed'));
    } finally {
      setUploadingSuggestedImage(false);
    }
  }, [templateEntityId, templateEntityType, templateTableName, templateDrafts.imageUrl]);

  // Suggest an already-existing URL (for example one inventory photo) as the
  // catalog cover candidate. This mirrors Collection inspector behavior.
  const suggestUrlAsCover = useCallback(async (url: string) => {
    if (!templateEntityId) {
      setActionError(t('inspectorMisc.itemNotFoundForSuggestImage'));
      return;
    }
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl) {
      setActionError(t('inspectorMisc.noImageToSuggest'));
      return;
    }
    setActionError(null);
    try {
      setUploadingSuggestedImage(true);
      await governanceApi.createSuggestion({
        EntityType: templateEntityType,
        TableName: templateTableName,
        FieldName: 'catalogImages',
        EntityId: templateEntityId,
        OldValue: normalizeGovernanceValue(templateDrafts.imageUrl),
        NewValue: cleanUrl,
        Payload: buildCatalogImageSuggestionPayload(cleanUrl),
      });
      setTemplateDrafts((prev) => ({ ...prev, imageUrl: cleanUrl }));
      initialTemplateRef.current = { ...initialTemplateRef.current, imageUrl: cleanUrl };
      setLocalImageUrl(cleanUrl);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.coverSuggestFailed'));
    } finally {
      setUploadingSuggestedImage(false);
    }
  }, [templateEntityId, templateEntityType, templateTableName, templateDrafts.imageUrl]);

  // ── delete ────────────────────────────────────────────────────────────────
  const deleteItem = useCallback(async () => {
    const copyId = activeCopy?.Id;
    if (!copyId || isDeleting) return;
    // Optimistic-first UX: remove locally and close immediately.
    try { onCopyDeleted?.(String(copyId)); } catch { /* swallow */ }
    setDeleteConfirmVisible(false);
    onClose();
    try {
      setIsDeleting(true);
      setActionError(null);
      await inventoryApi.removeItemFromInventory(copyId);
      emitInventoryRefresh('items');
      emitInventoryRefresh('collections');
      emitInventoryRefresh('wishlist');
    } catch (err) {
      // Non-blocking rollback strategy: force a refresh so server truth is restored.
      emitInventoryRefresh('items');
      emitInventoryRefresh('collections');
      emitInventoryRefresh('wishlist');
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.itemDeleteFailed'));
    } finally {
      setIsDeleting(false);
    }
  }, [activeCopy?.Id, isDeleting, onClose, onCopyDeleted]);

  // ── return ────────────────────────────────────────────────────────────────
  const _toNum = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const _rarityScore = _toNum(item?.rarityScore);
  // Also pull stats from activeCopy.Item (populated by mapToExpandedResponse) as fallback
  const _itemRecord: any = (activeCopy as any)?.Item || {};
  const _fmtDate = (v: unknown): string | null => {
    if (!v) return null;
    try { return new Date(v as any).toISOString(); } catch { return null; }
  };
  const marketStats = {
    priceMin: _toNum(item?.marketPriceMin ?? _itemRecord?.MarketPriceMin),
    priceMax: _toNum(item?.marketPriceMax ?? _itemRecord?.MarketPriceMax),
    priceAvg: _toNum(item?.marketPriceAvg ?? _itemRecord?.MarketPriceAvg),
    priceMedian: _toNum(item?.marketPriceMedian ?? _itemRecord?.MarketPriceMedian),
    priceCount: Math.max(0, Number(item?.marketPriceCount ?? _itemRecord?.MarketPriceCount ?? 0) || 0),
    priceCurrency: String(item?.marketPriceCurrency ?? _itemRecord?.MarketPriceCurrency ?? '').trim() || null,
    lastTransactionPrice: _toNum(item?.lastTransactionPrice ?? _itemRecord?.LastTransactionPrice),
    lastTransactionAt: _fmtDate(item?.lastTransactionAt ?? _itemRecord?.LastTransactionAt),
    lastTransactionCurrency: String(item?.lastTransactionCurrency ?? _itemRecord?.LastTransactionCurrency ?? '').trim() || null,
    totalOwners: _toNum(item?.totalOwners ?? _itemRecord?.TotalOwners),
    totalListings: _toNum(item?.totalListings ?? _itemRecord?.TotalListings),
    totalCopiesReported: _toNum(item?.totalCopiesReported ?? _itemRecord?.TotalCopiesReported ?? item?.totalOwners ?? _itemRecord?.TotalOwners),
    listingsForSaleCount: _toNum(item?.listingsForSaleCount ?? _itemRecord?.ListingsForSaleCount),
    listingsForTradeCount: _toNum(item?.listingsForTradeCount ?? _itemRecord?.ListingsForTradeCount),
    listingsForAuctionCount: _toNum(item?.listingsForAuctionCount ?? _itemRecord?.ListingsForAuctionCount),
    wishlistCount: _toNum(item?.wishlistCount ?? _itemRecord?.WishlistCount),
    advisorTrackedCount: _toNum(item?.advisorTrackedCount ?? _itemRecord?.AdvisorTrackedCount),
    listingsCreatedCount: _toNum(item?.listingsCreatedCount ?? _itemRecord?.ListingsCreatedCount ?? item?.totalListings ?? _itemRecord?.TotalListings),
    listingsRemovedCount: _toNum(item?.listingsRemovedCount ?? _itemRecord?.ListingsRemovedCount),
    closedListingsCount: _toNum(item?.closedListingsCount ?? _itemRecord?.ClosedListingsCount ?? item?.totalTransactionsCount ?? _itemRecord?.TotalTransactionsCount),
    totalListingDurationSeconds: _toNum(item?.totalListingDurationSeconds ?? _itemRecord?.TotalListingDurationSeconds),
    firstListingAt: _fmtDate(item?.firstListingAt ?? _itemRecord?.FirstListingAt),
    lastListingAt: _fmtDate(item?.lastListingAt ?? _itemRecord?.LastListingAt),
    firstDelistAt: _fmtDate(item?.firstDelistAt ?? _itemRecord?.FirstDelistAt),
    lastDelistAt: _fmtDate(item?.lastDelistAt ?? _itemRecord?.LastDelistAt),
    salePrice: _toNum(item?.salePrice ?? _itemRecord?.SalePrice),
    auctionMinimum: _toNum(item?.auctionMinimum ?? _itemRecord?.AuctionMinimum),
    totalTransactionsCount: _toNum(item?.totalTransactionsCount ?? _itemRecord?.TotalTransactionsCount),
    totalVolumeTraded: _toNum(item?.totalVolumeTraded ?? _itemRecord?.TotalVolumeTraded),
    firstTransactionAt: _fmtDate(item?.firstTransactionAt ?? _itemRecord?.FirstTransactionAt),
    rarityScore: _rarityScore,
    rarityLabel: (item?.rarity as string | undefined) ?? null,
  };

  return {
    activeCopy, copyIndex, hasMultipleCopies, cycleCopy,
    name, numberText, imageUrl, nickname, collectionName,
    effectiveStatus, isOwned, isHydratingCopy,
    hasBasicInventory, hasValuation, canForTrade, canForSale, canForAuction,
    hasInventoryImage, hasLocation, marketReadinessMissing, isMarketReady,
    marketStats,
    isLoading, actionError, setActionError,
    updateStatus,
    inventoryDrafts, editingField, editValue, openInventoryEnum,
    setEditValue, setOpenInventoryEnum, startEdit, commitEdit, commitEnum,
    templateDrafts, templateEntityId, templateEntityType, templateTableName, templateEntityVersionId,
    templateEditingField, templateEditValue, setTemplateEditValue, startTemplateEdit, commitTemplateSuggestion,
    wishlistEntryId: wishlistEntryIdState,
    wishlistTrackerEnabled: wishlistTrackerEnabledState,
    wishlistAgentEnabled: wishlistAgentEnabledState,
    isWishlistMode,
    addToWishlist, removeFromWishlist, toggleWishlistTracker, toggleWishlistAgent,
    siblingVersions, siblingVersionsLoading, siblingVersionPending, toggleSiblingVersionWishlist,
    inventoryImages, localImageUrl, setLocalImageUrl,
    headerMenuOpen, setHeaderMenuOpen,
    viewerInventoryMenuOpen, setViewerInventoryMenuOpen,
    viewerSuggestMenuOpen, setViewerSuggestMenuOpen,
    uploadingInventoryImage, uploadingSuggestedImage,
    pickAndUploadInventoryImage, pickAndUploadSuggestedImage,
    suggestUrlAsCover,
    setInventoryPrimary, removeInventoryImage,
    isDeleting, deleteConfirmVisible, setDeleteConfirmVisible, deleteItem,
    isSyncing,
    handleClose,
  };
}
