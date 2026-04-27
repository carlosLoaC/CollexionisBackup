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
import { inventoryApi, tradingApi, governanceApi, storageApi } from '@collexionis/lib';
import type { DisplayItem } from '@collexionis/lib/models';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { useAuth } from '@/contexts/AuthContext';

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

// ─── Types ───────────────────────────────────────────────────────────────────

/**
 * Template item from catalog, potentially enriched with version data by the parent screen.
 * The parent (MyItems.tsx) adds itemVersionId, itemVersion etc. from the API response.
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
  wishlistTargetId?: string;
  wishlistTargetType?: 'item' | 'itemVersion' | 'collection';
  onWishlistChanged?: () => void;
  onClose: () => void;
};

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
  /** True when condition AND acquisitionType are filled */
  hasBasicInventory: boolean;
  /** True when pricePaid > 0 OR currentEstimatedValue > 0 */
  hasValuation: boolean;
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
  isWishlistMode: boolean;
  addToWishlist: () => Promise<void>;
  removeFromWishlist: () => Promise<void>;
  toggleWishlistTracker: () => Promise<void>;

  // ── images ───────────────────────────────────────────────────────────────
  inventoryImages: string[];
  localImageUrl: string | undefined;
  setLocalImageUrl: (url: string | undefined) => void;
  imageViewerVisible: boolean;
  setImageViewerVisible: (v: boolean) => void;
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

  // ── delete ───────────────────────────────────────────────────────────────
  isDeleting: boolean;
  deleteConfirmVisible: boolean;
  setDeleteConfirmVisible: (v: boolean) => void;
  deleteItem: () => Promise<void>;

  // ── close ────────────────────────────────────────────────────────────────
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
      if (e && typeof e === 'object' && typeof (e as { url?: unknown }).url === 'string') {
        const url = String((e as { url: unknown }).url).trim();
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

function buildInventoryImagesPayload(images: string[]): string {
  return JSON.stringify({ images });
}

function buildInventoryImageInputs(images: string[]) {
  return images.map((url, i) => ({
    url,
    isPrimary: i === 0,
    sortOrder: i,
    visibility: 'OWNER_ONLY' as const,
    source: 'collector_upload',
  }));
}

function buildCatalogImageSuggestionPayload(url: string) {
  return { catalogImages: [{ url, isPrimary: true, sortOrder: 0, source: 'collector_suggestion' }] };
}

function normalizeGovernanceValue(value?: string | null): string {
  return String(value ?? '').trim() || 'none';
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
    wishlistTargetId: wishlistTargetIdProp,
    wishlistTargetType: wishlistTargetTypeProp,
    onWishlistChanged,
    onClose,
  } = input;

  const { user, actorId } = useAuth();

  // ── state ─────────────────────────────────────────────────────────────────
  const [copyIndex, setCopyIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [wishlistEntryIdState, setWishlistEntryIdState] = useState<string | null>(null);
  const [wishlistTrackerEnabledState, setWishlistTrackerEnabledState] = useState(false);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [viewerInventoryMenuOpen, setViewerInventoryMenuOpen] = useState(false);
  const [viewerSuggestMenuOpen, setViewerSuggestMenuOpen] = useState(false);
  const [uploadingInventoryImage, setUploadingInventoryImage] = useState(false);
  const [uploadingSuggestedImage, setUploadingSuggestedImage] = useState(false);
  const [inventoryImages, setInventoryImages] = useState<string[]>([]);
  const [localImageUrl, setLocalImageUrl] = useState<string | undefined>(undefined);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [inventoryDrafts, setInventoryDrafts] = useState<Record<string, string>>({});
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [openInventoryEnum, setOpenInventoryEnum] = useState<string | null>(null);
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, string>>({});
  const [templateEditingField, setTemplateEditingField] = useState<string | null>(null);
  const [templateEditValue, setTemplateEditValue] = useState('');

  // ── refs ──────────────────────────────────────────────────────────────────
  const isFlushingRef = useRef(false);
  const prevVisibleRef = useRef(false);
  const initialInventoryRef = useRef<Record<string, string>>({});
  const initialTemplateRef = useRef<Record<string, string>>({});
  const templateSuggestionInFlightRef = useRef<Record<string, string>>({});
  const lastNonEmptyCopiesRef = useRef<DisplayItem[]>([]);

  // ── copy stability across hydration cycles ───────────────────────────────
  useEffect(() => {
    if (copies.length > 0) lastNonEmptyCopiesRef.current = copies;
  }, [copies]);

  const resolvedCopies = useMemo(() => {
    if (copies.length > 0) return copies;
    if (hydratingCopy && lastNonEmptyCopiesRef.current.length > 0) return lastNonEmptyCopiesRef.current;
    return [];
  }, [copies, hydratingCopy]);

  const activeCopy = resolvedCopies[copyIndex] ?? null;
  const hasMultipleCopies = resolvedCopies.length > 1;
  const isOwned = resolvedCopies.length > 0;

  // ── display derivations ───────────────────────────────────────────────────
  const templateItem = activeCopy?.item ?? null;
  const numberText = String(templateItem?.number ?? item?.number ?? '').trim();
  const resolvedName = String(templateItem?.name ?? item?.name ?? '').trim();
  const name = resolvedName || (numberText ? `Item ${numberText}` : 'Item');
  const imageUrl =
    localImageUrl ||
    activeCopy?.primaryImageUrl ||
    (activeCopy?.imageUrl as string | undefined) ||
    templateItem?.imageUrl ||
    item?.imageUrl ||
    inventoryImages[0];
  const nickname = inventoryDrafts.nickname || activeCopy?.nickname || '';
  const collectionName =
    collectionNameProp ||
    (templateItem?.collection?.name as string | undefined) ||
    (item?.collection?.name as string | undefined) ||
    '';
  const effectiveStatus = inventoryDrafts.status || activeCopy?.status || 'Active';

  // ── template metadata (for governance suggestions) ────────────────────────
  const templateEntityVersionId = item?.itemVersionId ?? null;
  const templateEntityType = templateEntityVersionId ? 'ITEM_VERSION' : 'ITEM';
  const templateTableName = templateEntityVersionId ? 'ItemVersion' : 'Item';
  const templateEntityId = String(templateEntityVersionId || activeCopy?.itemId || item?.id || '');

  // ── action gates ──────────────────────────────────────────────────────────
  const effectiveCondition = inventoryDrafts.condition || activeCopy?.condition || '';
  const effectiveAcquisitionType = inventoryDrafts.acquisitionType || activeCopy?.acquisitionType || '';
  const hasBasicInventory = Boolean(effectiveCondition && effectiveAcquisitionType);
  const hasValuation = Boolean(
    toPositiveNumber(inventoryDrafts.pricePaid !== '' ? inventoryDrafts.pricePaid : activeCopy?.pricePaid) ||
    toPositiveNumber(inventoryDrafts.currentEstimatedValue !== '' ? inventoryDrafts.currentEstimatedValue : activeCopy?.currentEstimatedValue),
  );
  const canForTrade = isOwned && hasBasicInventory;
  const canForSale = isOwned && hasBasicInventory && hasValuation;
  const canForAuction = isOwned && hasBasicInventory && hasValuation;
  const isHydratingCopy = Boolean(hydratingCopy && isOwned && !activeCopy?.id);
  const isWishlistMode = !isOwned && Boolean(wishlistEntryIdState || wishlistEntryIdProp);

  // ── copy navigation ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible || !resolvedCopies.length) { setCopyIndex(0); return; }
    if (selectedCopyId) {
      const idx = resolvedCopies.findIndex((c) => c.id === String(selectedCopyId));
      setCopyIndex(idx >= 0 ? idx : 0);
    } else {
      setCopyIndex(0);
    }
  }, [resolvedCopies, selectedCopyId, visible]);

  const cycleCopy = useCallback((dir: 'prev' | 'next') => {
    if (!hasMultipleCopies) return;
    setCopyIndex((prev) => {
      const next = dir === 'next' ? prev + 1 : prev - 1;
      return ((next % resolvedCopies.length) + resolvedCopies.length) % resolvedCopies.length;
    });
  }, [hasMultipleCopies, resolvedCopies.length]);

  // ── init image state ──────────────────────────────────────────────────────
  useEffect(() => {
    setLocalImageUrl(activeCopy?.primaryImageUrl || (activeCopy?.imageUrl as string | undefined) || item?.imageUrl || undefined);
  }, [activeCopy, item]);

  useEffect(() => {
    const imgs = Array.from(new Set([
      ...extractImageUrls(activeCopy?.inventoryImages),
      ...extractImageUrls(activeCopy?.inventoryPrimaryImageUrl),
      ...extractImageUrls(activeCopy?.storageReference as unknown),
    ]));
    setInventoryImages(imgs);
  }, [activeCopy]);

  // ── init inventory drafts ─────────────────────────────────────────────────
  useEffect(() => {
    const asDraft = (v: unknown) => String(v ?? '').trim();
    const nextDrafts: Record<string, string> = {
      status: asDraft(activeCopy?.status),
      acquisitionType: asDraft(activeCopy?.acquisitionType),
      condition: asDraft(activeCopy?.condition),
      nickname: asDraft(activeCopy?.nickname),
      pricePaid: activeCopy?.pricePaid != null ? String(activeCopy.pricePaid) : '',
      currency: asDraft(activeCopy?.currency) || 'USD',
      currentEstimatedValue: activeCopy?.currentEstimatedValue != null ? String(activeCopy.currentEstimatedValue) : '',
      location: asDraft(activeCopy?.location),
      storageReference: asDraft(activeCopy?.storageReference as unknown as string),
      notes: asDraft(activeCopy?.notes),
      specialCharacteristics: asDraft(activeCopy?.specialCharacteristics),
    };
    setInventoryDrafts((prev) => {
      // Preserve user-made changes through activeCopy re-init (e.g. hydration wipe)
      const merged: Record<string, string> = { ...nextDrafts };
      for (const key of Object.keys(prev)) {
        if (prev[key] !== (initialInventoryRef.current[key] ?? '')) {
          merged[key] = prev[key];
        }
      }
      return merged;
    });
    initialInventoryRef.current = nextDrafts;
    setOpenInventoryEnum(null);
    setEditingField(null);
  }, [activeCopy, copyIndex]);

  // ── init template drafts ──────────────────────────────────────────────────
  useEffect(() => {
    if (!item) return;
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
        }
        return;
      }
      const targetId = wishlistTargetIdProp || (templateEntityVersionId ? String(templateEntityVersionId) : item?.id || '');
      const targetType: 'item' | 'itemVersion' | 'collection' = wishlistTargetTypeProp || (templateEntityVersionId ? 'itemVersion' : 'item');
      if (!targetId) return;
      try {
        const check = await tradingApi.checkWishlistTarget(userId, targetType, targetId);
        if (!check?.inWishlist) {
          if (!cancelled) { setWishlistEntryIdState(null); setWishlistTrackerEnabledState(false); }
          return;
        }
        const rows = await tradingApi.getMyWishlistEntries(userId);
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
        }
      } catch {
        if (!cancelled) { setWishlistEntryIdState(null); setWishlistTrackerEnabledState(false); }
      }
    };

    void hydrate();
    return () => { cancelled = true; };
  }, [visible, isOwned, wishlistEntryIdProp, wishlistTrackerEnabledProp, wishlistTargetIdProp, wishlistTargetTypeProp, item?.id, actorId, user?.id, templateEntityVersionId]);

  // ── flush pending text edits on close ────────────────────────────────────
  const flushPendingChanges = useCallback(async () => {
    if (isFlushingRef.current) return;
    isFlushingRef.current = true;
    try {
      const copyId = activeCopy?.id;
      if (!copyId) return;
      const payload: Record<string, unknown> = {};
      const draftToContractKey: Record<string, string> = {
        acquisitionType: 'AcquisitionType',
        condition: 'Condition',
        nickname: 'Nickname',
        pricePaid: 'PricePaid',
        currency: 'Currency',
        currentEstimatedValue: 'CurrentEstimatedValue',
        location: 'Location',
        notes: 'Notes',
        specialCharacteristics: 'SpecialCharacteristics',
      };
      const changed = Object.entries(inventoryDrafts).filter(
        ([key, value]) => (initialInventoryRef.current[key] ?? '') !== (value ?? ''),
      );
      for (const [key, value] of changed) {
        if (key === 'status') continue; // status always flushed immediately
        const contractKey = draftToContractKey[key];
        if (!contractKey) continue;
        if (key === 'pricePaid' || key === 'currentEstimatedValue') {
          payload[contractKey] = value === '' ? undefined : Number(value);
        } else {
          payload[contractKey] = value === '' ? undefined : value;
        }
      }
      if (Object.keys(payload).length > 0) {
        await inventoryApi.updateInventoryItem(copyId, payload as any);
        initialInventoryRef.current = { ...inventoryDrafts };
        emitInventoryRefresh('items');
        emitInventoryRefresh('wishlist');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudieron sincronizar los cambios');
    } finally {
      isFlushingRef.current = false;
    }
  }, [activeCopy?.id, inventoryDrafts]);

  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    if (wasVisible && !visible) void flushPendingChanges();
    prevVisibleRef.current = visible;
  }, [visible, flushPendingChanges]);

  const handleClose = useCallback(async () => {
    await flushPendingChanges();
    onClose();
  }, [flushPendingChanges, onClose]);

  // ── status mutation (IMMEDIATE — no deferred flush) ───────────────────────
  const updateStatus = useCallback(async (nextStatus: string) => {
    if (nextStatus === 'ForTrade' && !canForTrade) {
      setActionError('Trueque requiere que condición y tipo de adquisición estén definidos.');
      return;
    }
    if ((nextStatus === 'ForSale' || nextStatus === 'ForAuction') && !canForSale) {
      setActionError('Venta/Puja requieren condición, tipo de adquisición y valor económico (PricePaid o CurrentEstimatedValue > 0).');
      return;
    }
    const copyId = activeCopy?.id;
    if (!copyId) {
      setActionError('No se pudo identificar la copia. Cierra y vuelve a abrir el inspector.');
      return;
    }
    if (isFlushingRef.current) return;
    setActionError(null);
    // Optimistic UI
    setInventoryDrafts((prev) => ({ ...prev, status: nextStatus }));
    isFlushingRef.current = true;
    try {
      setIsLoading(true);
      await inventoryApi.updateInventoryItem(copyId, { Status: nextStatus });
      initialInventoryRef.current = { ...initialInventoryRef.current, status: nextStatus };
      emitInventoryRefresh('items');
      emitInventoryRefresh('wishlist');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo actualizar el estado';
      setActionError(message);
      // Revert optimistic
      setInventoryDrafts((prev) => ({ ...prev, status: initialInventoryRef.current.status ?? '' }));
    } finally {
      setIsLoading(false);
      isFlushingRef.current = false;
    }
  }, [activeCopy?.id, canForTrade, canForSale]);

  // ── inventory draft editing ───────────────────────────────────────────────
  const startEdit = useCallback((field: string, current: unknown) => {
    setEditingField(field);
    setEditValue(String(current ?? ''));
  }, []);

  const commitEdit = useCallback((field: string) => {
    setInventoryDrafts((prev) => ({ ...prev, [field]: editValue }));
    setEditingField(null);
  }, [editValue]);

  const commitEnum = useCallback((field: string, value: string) => {
    setInventoryDrafts((prev) => ({ ...prev, [field]: value }));
    setOpenInventoryEnum(null);
  }, []);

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
    if (templateSuggestionInFlightRef.current[fieldName] === nextValue) return;
    templateSuggestionInFlightRef.current[fieldName] = nextValue;
    try {
      await governanceApi.createSuggestion({
        entityType: templateEntityType,
        tableName: templateTableName,
        fieldName,
        entityId: templateEntityId,
        oldValue: normalizeGovernanceValue(previousValue),
        newValue: normalizeGovernanceValue(nextValue),
      });
      initialTemplateRef.current = { ...initialTemplateRef.current, [fieldName]: nextValue };
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo enviar la sugerencia.');
    } finally {
      if (templateSuggestionInFlightRef.current[fieldName] === nextValue) {
        delete templateSuggestionInFlightRef.current[fieldName];
      }
    }
  }, [templateEntityId, templateEntityType, templateTableName]);

  // ── wishlist mutations ────────────────────────────────────────────────────
  const resolveWishlistTarget = useCallback(() => {
    const targetId = wishlistTargetIdProp || (templateEntityVersionId ? String(templateEntityVersionId) : item?.id || '');
    const targetType: 'item' | 'itemVersion' | 'collection' = wishlistTargetTypeProp || (templateEntityVersionId ? 'itemVersion' : 'item');
    return { targetId, targetType };
  }, [wishlistTargetIdProp, wishlistTargetTypeProp, templateEntityVersionId, item?.id]);

  const addToWishlist = useCallback(async () => {
    if (isLoading || isOwned) return;
    const userId = actorId || user?.id;
    if (!userId) { setActionError('Debes iniciar sesión para agregar a wishlist'); return; }
    const { targetId, targetType } = resolveWishlistTarget();
    if (!targetId) { setActionError('No se pudo resolver el objetivo para wishlist'); return; }
    try {
      setIsLoading(true);
      setActionError(null);
      const existing = await tradingApi.checkWishlistTarget(userId, targetType, targetId);
      if (!existing?.inWishlist) {
        const created = await tradingApi.addTargetToWishlistEntry(userId, targetType, targetId);
        const wishlistId = (created as { id?: unknown })?.id;
        if (wishlistId) {
          await tradingApi.updateWishlistTracker(String(wishlistId), userId, { trackerEnabled: true });
          setWishlistEntryIdState(String(wishlistId));
          setWishlistTrackerEnabledState(true);
        }
      }
      onWishlistChanged?.();
      emitInventoryRefresh('items');
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error al agregar a wishlist');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, isOwned, actorId, user?.id, resolveWishlistTarget, onWishlistChanged]);

  const removeFromWishlist = useCallback(async () => {
    if (isLoading) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) { setActionError('No se encontró registro de wishlist'); return; }
    try {
      setIsLoading(true);
      setActionError(null);
      await tradingApi.removeFromWishlist(entryId, userId);
      setWishlistEntryIdState(null);
      setWishlistTrackerEnabledState(false);
      onWishlistChanged?.();
      emitInventoryRefresh('wishlist');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo quitar de wishlist');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, actorId, user?.id, wishlistEntryIdState, onWishlistChanged]);

  const toggleWishlistTracker = useCallback(async () => {
    if (isLoading) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) { setActionError('No se encontró registro de wishlist'); return; }
    try {
      setIsLoading(true);
      setActionError(null);
      const next = !wishlistTrackerEnabledState;
      await tradingApi.updateWishlistTracker(entryId, userId, { trackerEnabled: next });
      setWishlistTrackerEnabledState(next);
      onWishlistChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el tracker');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, actorId, user?.id, wishlistEntryIdState, wishlistTrackerEnabledState, onWishlistChanged]);

  // ── image upload ──────────────────────────────────────────────────────────
  const pickAndUploadInventoryImage = useCallback(async (source: 'library' | 'camera') => {
    const copyId = activeCopy?.id;
    if (!copyId) { setActionError('No se encontró la copia del inventario.'); return; }
    const itemId = activeCopy?.itemId || item?.id;
    if (!itemId) { setActionError('No se encontró el item para cargar imagen.'); return; }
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
      if (!asset.base64) throw new Error('No se pudo leer la imagen seleccionada.');
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        scope: 'itemImage',
        entityId: String(itemId),
        base64: `data:${mimeType};base64,${asset.base64}`,
        bucket: 'item-images',
        mimeType,
        fileName: asset.fileName || `item-inventory-${Date.now()}.jpg`,
        persist: false,
        makePublic: true,
      });
      const url = upload.publicUrl || upload.signedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      const nextImages = Array.from(new Set([...inventoryImages, url]));
      const payload = buildInventoryImagesPayload(nextImages);
      await inventoryApi.updateInventoryItem(copyId, {
        StorageReference: payload,
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      setInventoryImages(nextImages);
      setInventoryDrafts((prev) => ({ ...prev, storageReference: payload }));
      initialInventoryRef.current = { ...initialInventoryRef.current, storageReference: payload };
      setLocalImageUrl(url);
      emitInventoryRefresh('items');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No fue posible cargar la imagen.');
    } finally {
      setUploadingInventoryImage(false);
    }
  }, [activeCopy?.id, activeCopy?.itemId, item?.id, inventoryImages]);

  const pickAndUploadSuggestedImage = useCallback(async (source: 'library' | 'camera') => {
    if (!templateEntityId) { setActionError('No se encontró el item para sugerir imagen.'); return; }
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
      if (!asset.base64) throw new Error('No se pudo leer la imagen seleccionada.');
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        scope: 'itemImage',
        entityId: templateEntityId,
        base64: `data:${mimeType};base64,${asset.base64}`,
        bucket: 'item-images',
        mimeType,
        fileName: asset.fileName || `item-template-${Date.now()}.jpg`,
        persist: false,
        makePublic: true,
      });
      const url = upload.publicUrl || upload.signedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      await governanceApi.createSuggestion({
        entityType: templateEntityType,
        tableName: templateTableName,
        fieldName: 'catalogImages',
        entityId: templateEntityId,
        oldValue: normalizeGovernanceValue(templateDrafts.imageUrl),
        newValue: url,
        payload: buildCatalogImageSuggestionPayload(url),
      });
      setTemplateDrafts((prev) => ({ ...prev, imageUrl: url }));
      initialTemplateRef.current = { ...initialTemplateRef.current, imageUrl: url };
      setLocalImageUrl(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No fue posible sugerir la imagen.');
    } finally {
      setUploadingSuggestedImage(false);
    }
  }, [templateEntityId, templateEntityType, templateTableName, templateDrafts.imageUrl]);

  // ── delete ────────────────────────────────────────────────────────────────
  const deleteItem = useCallback(async () => {
    const copyId = activeCopy?.id;
    if (!copyId || isDeleting) return;
    try {
      setIsDeleting(true);
      setActionError(null);
      await inventoryApi.removeItemFromInventory(copyId);
      emitInventoryRefresh('items');
      emitInventoryRefresh('collections');
      emitInventoryRefresh('wishlist');
      setDeleteConfirmVisible(false);
      onClose();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error al eliminar el item');
    } finally {
      setIsDeleting(false);
    }
  }, [activeCopy?.id, isDeleting, onClose]);

  // ── return ────────────────────────────────────────────────────────────────
  return {
    activeCopy, copyIndex, hasMultipleCopies, cycleCopy,
    name, numberText, imageUrl, nickname, collectionName,
    effectiveStatus, isOwned, isHydratingCopy,
    hasBasicInventory, hasValuation, canForTrade, canForSale, canForAuction,
    isLoading, actionError, setActionError,
    updateStatus,
    inventoryDrafts, editingField, editValue, openInventoryEnum,
    setEditValue, setOpenInventoryEnum, startEdit, commitEdit, commitEnum,
    templateDrafts, templateEntityId, templateEntityType, templateTableName, templateEntityVersionId,
    templateEditingField, templateEditValue, setTemplateEditValue, startTemplateEdit, commitTemplateSuggestion,
    wishlistEntryId: wishlistEntryIdState,
    wishlistTrackerEnabled: wishlistTrackerEnabledState,
    isWishlistMode,
    addToWishlist, removeFromWishlist, toggleWishlistTracker,
    inventoryImages, localImageUrl, setLocalImageUrl,
    imageViewerVisible, setImageViewerVisible,
    headerMenuOpen, setHeaderMenuOpen,
    viewerInventoryMenuOpen, setViewerInventoryMenuOpen,
    viewerSuggestMenuOpen, setViewerSuggestMenuOpen,
    uploadingInventoryImage, uploadingSuggestedImage,
    pickAndUploadInventoryImage, pickAndUploadSuggestedImage,
    isDeleting, deleteConfirmVisible, setDeleteConfirmVisible, deleteItem,
    handleClose,
  };
}
