import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { applyOverlay } from '@/utils/entity-overlay';
import { enqueueMutation } from '@/utils/mutation-outbox';
import { useI18n } from '@/contexts/I18nContext';
import { governanceApi, inventoryApi, storageApi } from '@collexionis/lib';
import type { DisplayCollection } from '@collexionis/lib/models';

export type CollectionInspectorInput = {
  visible: boolean;
  userCollectionId: string | null;
  collectionId?: string | null;
  copies?: DisplayCollection[];
  selectedCopyId?: string | null;
  onClose: () => void;
};

type MarketStatus = {
  exchange: boolean;
  sale: boolean;
  auction: boolean;
};

type InventoryDrafts = Record<string, string>;

export type CollectionInspectorHandle = {
  data: DisplayCollection | null;
  isLoading: boolean;
  actionError: string | null;
  copyIndex: number;
  setCopyIndex: (idx: number) => void;
  copiesList: DisplayCollection[];
  activeCopy: DisplayCollection | null;
  resolvedCollectionId: string;
  resolvedUserCollectionId: string;
  activeStatus: string;
  marketStatus: MarketStatus;
  inventoryDrafts: InventoryDrafts;
  hasBasicInventory: boolean;
  hasMarketValuation: boolean;
  hasInventoryImage: boolean;
  hasLocation: boolean;
  /** Ordered list of fields blocking market actions. Empty when ready. */
  marketReadinessMissing: Array<'condition' | 'acquisitionType' | 'pricePaid' | 'currentEstimatedValue' | 'currency' | 'location' | 'inventoryImage' | 'unappraisedItems'>;
  /** Count of owned items missing an appraisal (currentEstimatedValue). */
  unappraisedItemsCount: number;
  /** Total owned items inside the collection (appraised + unappraised). */
  ownedItemsCount: number;
  /** True when ALL strict gate fields are filled. */
  isMarketReady: boolean;
  /** Inventory image URLs (read-only convenience for UI). */
  inventoryImages: string[];
  /** True while a background upload is in progress for this inspector. */
  uploadingInventoryImage: boolean;
  /** Picks an image from library/camera, uploads to storage, persists. */
  pickAndUploadInventoryImage: (source: 'library' | 'camera') => Promise<void>;
  /** Reorders the gallery so `url` becomes the primary image. */
  setInventoryPrimary: (url: string) => Promise<void>;
  /** Removes `url` from the gallery. */
  removeInventoryImage: (url: string) => Promise<void>;
  /** Template (catalog) image URL — index 0 of the image carousel. */
  templateImageUrl: string;
  /** True while a suggested-image upload is in progress. */
  uploadingSuggestedImage: boolean;
  /** Suggests a new catalog image for this collection via governance flow. */
  pickAndUploadSuggestedImage: (source: 'library' | 'camera') => Promise<void>;
  /** Submits a governance suggestion proposing an existing URL as new cover. */
  suggestUrlAsCover: (url: string) => Promise<void>;
  /** Submits a governance suggestion for any editable plantilla field. */
  suggestCollectionField: (
    fieldName: string,
    oldValue: unknown,
    newValue: unknown,
    extraPayload?: Record<string, unknown>,
  ) => Promise<void>;
  canForTrade: boolean;
  canForSale: boolean;
  canForAuction: boolean;
  /** True when acquisition type is unset (None/empty); inspector remains locked. */
  isAcquisitionTypeUnset: boolean;
  /** True when bundle PricePaid is set and there are BundledWithCollection items without a price */
  canDistribute: boolean;
  /** True while distribution is in progress */
  isDistributing: boolean;
  /** Distribute the bundle PricePaid to BundledWithCollection items via rarity-weighted algorithm */
  distributeBundlePrice: (force?: boolean) => Promise<void>;
  setInventoryDraft: (key: string, value: string) => void;
  refreshActiveCopy: () => Promise<void>;
  updateMarketType: (type: 'TRADE' | 'SALE' | 'AUCTION', currentlyActive: boolean) => void;
  reloadActiveCopy: () => Promise<void>;
  /** True while flush + API confirmation is in progress (blocks inspector UI on close). */
  isSyncing: boolean;
  flushPendingChanges: (draftsOverride?: Partial<InventoryDrafts>) => Promise<void>;
  handleClose: (draftsOverride?: Partial<InventoryDrafts>) => Promise<void>;
};

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function buildInventoryImageInputs(images: string[]) {
  return images.map((url, i) => ({
    url,
    isPrimary: i === 0,
    sortOrder: i,
    visibility: 'OWNER_ONLY' as const,
  }));
}

function deriveInventoryImagesFromCopy(copy: unknown): string[] {
  const raw = copy as any;
  const imageLists = [
    raw?.inventoryImages,
    raw?.InventoryImages,
    raw?.images,
    raw?.Images,
  ];

  const collected = imageLists
    .flatMap((list: unknown) => (Array.isArray(list) ? list : []))
    .map((entry: unknown) => {
      if (typeof entry === 'string') return entry.trim();
      if (!entry || typeof entry !== 'object') return '';
      const record = entry as Record<string, unknown>;
      const url =
        record.url
        ?? record.Url
        ?? record.publicUrl
        ?? record.PublicUrl
        ?? record.signedUrl
        ?? record.SignedUrl;
      return typeof url === 'string' ? url.trim() : '';
    })
    .filter(Boolean);

  const primary = String(
    raw?.inventoryPrimaryImageUrl
    || raw?.InventoryPrimaryImageUrl
    || raw?.primaryImageUrl
    || raw?.PrimaryImageUrl
    || raw?.inventoryPrimaryImage?.url
    || raw?.inventoryPrimaryImage?.Url
    || '',
  ).trim();

  const merged = Array.from(new Set([primary, ...collected].filter(Boolean)));
  return merged;
}

export function useCollectionInspector(input: CollectionInspectorInput): CollectionInspectorHandle {
  const {
    visible,
    userCollectionId,
    collectionId,
    copies,
    selectedCopyId,
    onClose,
  } = input;
  const { t } = useI18n();

  const [data, setData] = useState<DisplayCollection | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copyIndex, setCopyIndex] = useState(0);
  const [activeStatus, setActiveStatus] = useState('Active');
  const [marketStatus, setMarketStatus] = useState<MarketStatus>({ exchange: false, sale: false, auction: false });
  const [inventoryDrafts, setInventoryDrafts] = useState<InventoryDrafts>({});

  const lastNonEmptyCopiesRef = useRef<DisplayCollection[]>([]);

  useEffect(() => {
    if (!visible || !userCollectionId) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setActionError(null);
      try {
        const result = await inventoryApi.getUserCollectionById(userCollectionId);
        if (cancelled) return;
        setData((result as DisplayCollection) || null);
      } catch (err) {
        if (!cancelled) {
          setActionError(err instanceof Error ? err.message : t('inspectorMisc.collectionLoadFailed'));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [visible, userCollectionId]);

  const resolvedCopies = useMemo(() => {
    const raw = Array.isArray(copies) ? copies : [];
    // Order copies oldest-first by acquisition (createdAt) so the copy
    // navigator always shows copies in the same deterministic order
    // regardless of how the backend serialized them.
    const sortByCreatedAt = (arr: DisplayCollection[]): DisplayCollection[] => {
      if (arr.length <= 1) return arr;
      const ts = (c: DisplayCollection): number => {
        const r = (c as any)?.createdAt;
        if (!r) return Number.MAX_SAFE_INTEGER;
        const d = r instanceof Date ? r : new Date(r);
        const n = d.getTime();
        return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
      };
      return [...arr].sort((a, b) => {
        const da = ts(a);
        const db = ts(b);
        if (da !== db) return da - db;
        return String(a?.id || '').localeCompare(String(b?.id || ''));
      });
    };
    const next = sortByCreatedAt(raw);
    if (next.length > 0) {
      lastNonEmptyCopiesRef.current = next;
      return next;
    }
    if (lastNonEmptyCopiesRef.current.length > 0) {
      return lastNonEmptyCopiesRef.current;
    }
    return [];
  }, [copies]);

  const copiesList = useMemo(() => {
    if (resolvedCopies.length === 0) {
      return data ? [data] : [];
    }

    if (!data?.id) return resolvedCopies;

    const dataId = String(data.id);
    let replaced = false;
    const hydrated = resolvedCopies.map((copy) => {
      if (String(copy?.id || '') !== dataId) return copy;
      replaced = true;
      return { ...copy, ...data } as DisplayCollection;
    });

    if (!replaced && userCollectionId && dataId === String(userCollectionId)) {
      return [
        ...hydrated,
        data,
      ];
    }

    return hydrated;
  }, [resolvedCopies, data, userCollectionId]);

  const activeCopy = useMemo(() => {
    if (!copiesList.length) return data;
    const current = copiesList[Math.max(0, Math.min(copyIndex, copiesList.length - 1))] || null;
    if (
      current &&
      data?.id &&
      String(current.id || '') === String(data.id)
    ) {
      return { ...current, ...data } as DisplayCollection;
    }
    return current;
  }, [copiesList, copyIndex, data]);

  // Honor selectedCopyId only on visibility open. Once the inspector is
  // open, the user controls the index — a parent refresh must not yank
  // them back to the originally-selected copy.
  const copyIndexInitializedRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      copyIndexInitializedRef.current = false;
      return;
    }
    if (copyIndexInitializedRef.current) return;
    if (!copiesList.length) return;
    if (selectedCopyId) {
      const idx = copiesList.findIndex((c) => String(c?.id || '') === String(selectedCopyId));
      if (idx >= 0) setCopyIndex(idx);
      else setCopyIndex(0);
    } else {
      setCopyIndex(0);
    }
    copyIndexInitializedRef.current = true;
  }, [visible, selectedCopyId, copiesList]);

  useEffect(() => {
    const status = toText(activeCopy?.status) || 'Active';
    setActiveStatus(status);
    setMarketStatus({
      exchange: status === 'ForTrade',
      sale: status === 'ForSale',
      auction: status === 'ForAuction',
    });
    // Clean init — never spread previous copy's drafts to avoid bleed across copies.
    setInventoryDrafts({
      status,
      acquisitionType: toText(activeCopy?.acquisitionType),
      condition: toText(activeCopy?.condition),
      nickname: toText(activeCopy?.nickname),
      pricePaid: toText(activeCopy?.pricePaid),
      currency: toText(activeCopy?.currency),
      currentEstimatedValue: toText(activeCopy?.currentEstimatedValue),
      location: toText(activeCopy?.location),
      storageReference: toText((activeCopy as any)?.storageReference),
      notes: toText(activeCopy?.notes),
      specialCharacteristics: toText(activeCopy?.specialCharacteristics),
    });
  }, [activeCopy?.id]);

  const isAcquisitionTypeUnset = useMemo(() => {
    const raw = String(inventoryDrafts.acquisitionType || '').trim();
    return !raw || raw === 'None';
  }, [inventoryDrafts.acquisitionType]);

  const hasBasicInventory = useMemo(() => {
    return Boolean((inventoryDrafts.condition || '').trim() && !isAcquisitionTypeUnset);
  }, [inventoryDrafts.condition, isAcquisitionTypeUnset]);

  // ── strict market gate (mirror ItemInspector) ─────────────────────────────
  // The inventory image list lives on the user collection record; we accept
  // both `InventoryImages`/`inventoryImages` (array) and a JSON-encoded
  // `StorageReference` payload for backward compatibility.
  const [inventoryImages, setInventoryImages] = useState<string[]>([]);
  const [uploadingInventoryImage, setUploadingInventoryImage] = useState(false);
  const inventoryImageCopyIdRef = useRef<string | null>(null);

  useEffect(() => {
    const copyId = String(activeCopy?.id || '');
    const extracted = deriveInventoryImagesFromCopy(activeCopy);
    setInventoryImages((prev) => {
      if (inventoryImageCopyIdRef.current !== copyId) {
        inventoryImageCopyIdRef.current = copyId;
        return extracted;
      }
      // Keep optimistic gallery while parent list refresh catches up.
      if (extracted.length === 0 && prev.length > 0) return prev;
      return extracted;
    });
  }, [
    activeCopy?.id,
    (activeCopy as any)?.inventoryImages,
    (activeCopy as any)?.InventoryImages,
    (activeCopy as any)?.inventoryPrimaryImageUrl,
    (activeCopy as any)?.InventoryPrimaryImageUrl,
    (activeCopy as any)?.storageReference,
    (activeCopy as any)?.StorageReference,
    (activeCopy as any)?.images,
    (activeCopy as any)?.Images,
  ]);

  const hasInventoryImage = inventoryImages.length > 0;
  const hasLocation = useMemo(
    () => Boolean(String(inventoryDrafts.location || '').trim()),
    [inventoryDrafts.location],
  );
  const hasCurrency = useMemo(
    () => Boolean(String(inventoryDrafts.currency || '').trim()),
    [inventoryDrafts.currency],
  );
  // Market valuation at collection level: STRICT policy — every owned item
  // must have CurrentEstimatedValue. Bundle-level pricePaid or aggregate
  // totalEstimated are no longer sufficient: the user expects each element
  // inside the collection to be appraised before market actions unlock.
  const valueSummary = (activeCopy as any)?.valueSummary || null;
  const estimatedItemsCount = Number(valueSummary?.appraisedItemsCount || 0);
  const unappraisedItemsCount = Number(valueSummary?.unappraisedItemsCount || 0);
  const ownedItemsCount = estimatedItemsCount + unappraisedItemsCount;
  const hasAllOwnedItemsEstimated = ownedItemsCount > 0 && unappraisedItemsCount === 0;

  const hasMarketValuation = hasAllOwnedItemsEstimated;

  const marketReadinessMissing = useMemo<CollectionInspectorHandle['marketReadinessMissing']>(() => {
    const missing: CollectionInspectorHandle['marketReadinessMissing'] = [];
    if (!String(inventoryDrafts.condition || '').trim()) missing.push('condition');
    if (isAcquisitionTypeUnset) missing.push('acquisitionType');
    if (!hasAllOwnedItemsEstimated) missing.push('unappraisedItems');
    if (!hasCurrency) missing.push('currency');
    if (!hasLocation) missing.push('location');
    if (!hasInventoryImage) missing.push('inventoryImage');
    return missing;
  }, [
    inventoryDrafts.condition,
    isAcquisitionTypeUnset,
    hasAllOwnedItemsEstimated,
    hasCurrency,
    hasLocation,
    hasInventoryImage,
  ]);

  const isMarketReady = marketReadinessMissing.length === 0;

  const canForTrade = hasBasicInventory;
  const canForSale = canForTrade && hasMarketValuation;
  const canForAuction = canForSale;

  // ── distribution policy ───────────────────────────────────────────────────
  // canDistribute comes from the backend ValueSummary policy flag; we mirror
  // it locally so the UI can react without an extra round-trip.
  const canDistribute = Boolean((activeCopy as any)?.valueSummary?.canDistribute);
  const [isDistributing, setIsDistributing] = useState(false);

  const distributeBundlePrice = useCallback(async (force = false) => {
    const id = String(activeCopy?.id || userCollectionId || '').trim();
    if (!id || isDistributing) return;
    setActionError(null);
    setIsDistributing(true);
    try {
      await inventoryApi.distributeBundlePricePaid(id, force);
      // Reload the collection so the inspector reflects the new per-item prices.
      const fresh = await inventoryApi.getUserCollectionById(id);
      setData(fresh as DisplayCollection);
      emitInventoryRefresh('collections');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.bundleDistributeFailed'));
    } finally {
      setIsDistributing(false);
    }
  }, [activeCopy?.id, userCollectionId, isDistributing]);

  const resolvedCollectionId = String(
    collectionId ||
    activeCopy?.collectionId ||
    data?.collectionId ||
    '',
  );

  const resolvedUserCollectionId = String(activeCopy?.id || userCollectionId || '');

  const setInventoryDraft = useCallback((key: string, value: string) => {
    if (isAcquisitionTypeUnset && key !== 'acquisitionType') return;
    setInventoryDrafts((prev) => ({ ...prev, [key]: value }));
    // Local-first: surface the change to every observer (banner, cards, lists)
    // before the network round-trip. The consolidated PATCH is sent on
    // inspector close / copy switch via flushPendingChanges — NOT per-field —
    // to avoid "consumo hormiga" (one request per edit).
    const targetId = String(activeCopy?.id || resolvedUserCollectionId || '');
    if (!targetId) return;
    const isNumeric = key === 'pricePaid' || key === 'currentEstimatedValue';
    const overlayValue: unknown = isNumeric
      ? (value === '' ? undefined : Number(value))
      : (value === '' ? undefined : value);
    applyOverlay('user_collection', targetId, { [key]: overlayValue });
  }, [isAcquisitionTypeUnset, activeCopy?.id, resolvedUserCollectionId]);

  const refreshActiveCopy = useCallback(async () => {
    const id = String(resolvedUserCollectionId || '').trim();
    if (!id) return;
    setActionError(null);
    try {
      const result = await inventoryApi.getUserCollectionById(id);
      setData((result as DisplayCollection) || null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.inventoryCopyUpdateFailed'));
    }
  }, [resolvedUserCollectionId]);

  const updateMarketType = useCallback((type: 'TRADE' | 'SALE' | 'AUCTION', currentlyActive: boolean) => {
    if (!resolvedUserCollectionId || isLoading) return;

    const statusMap = {
      TRADE: 'ForTrade',
      SALE: 'ForSale',
      AUCTION: 'ForAuction',
    } as const;

    const previousStatus = activeStatus || 'Active';
    const newStatus = currentlyActive ? 'Active' : statusMap[type];

    if (!currentlyActive && (newStatus === 'ForSale' || newStatus === 'ForAuction') && !hasMarketValuation) {
      setActionError(t('inspectorMisc.collectionSaleAuctionRequirements'));
      return;
    }

    if (!currentlyActive && newStatus === 'ForTrade' && !hasBasicInventory) {
      setActionError(t('inspectorMisc.collectionTradeRequirements'));
      return;
    }

    setActionError(null);
    setActiveStatus(newStatus);
    setMarketStatus({
      exchange: newStatus === 'ForTrade',
      sale: newStatus === 'ForSale',
      auction: newStatus === 'ForAuction',
    });
    setInventoryDrafts((prev) => ({ ...prev, status: newStatus }));

    void (async () => {
      try {
        await inventoryApi.updateUserCollection(resolvedUserCollectionId, { Status: newStatus });
        emitInventoryRefresh('collections');
        emitInventoryRefresh('wishlist');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t('inspectorMisc.marketStatusUpdateFailed'));
        setActiveStatus(previousStatus);
        setMarketStatus({
          exchange: previousStatus === 'ForTrade',
          sale: previousStatus === 'ForSale',
          auction: previousStatus === 'ForAuction',
        });
        setInventoryDrafts((prev) => ({ ...prev, status: previousStatus }));
      }
    })();
  }, [resolvedUserCollectionId, isLoading, activeStatus, hasMarketValuation, hasBasicInventory]);

  const reloadActiveCopy = useCallback(async () => {
    const targetId = String(resolvedUserCollectionId || '').trim();
    if (!targetId) return;
    try {
      setActionError(null);
      const fresh = await inventoryApi.getUserCollectionById(targetId);
      setData(fresh as DisplayCollection);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.collectionReloadFailed'));
    }
  }, [resolvedUserCollectionId]);

  const flushPendingChanges = useCallback(async (draftsOverride?: Partial<InventoryDrafts>) => {
    if (!resolvedUserCollectionId) return;
    const effectiveDrafts = (draftsOverride
      ? { ...inventoryDrafts, ...draftsOverride }
      : inventoryDrafts) as InventoryDrafts;
    const payload: Record<string, unknown> = {};

    const setIfChanged = (
      contractKey: string,
      draftKey: keyof InventoryDrafts,
      sourceKey: keyof DisplayCollection,
    ) => {
      const nextValue = toText(effectiveDrafts[draftKey]).trim();
      const prevValue = toText((activeCopy as any)?.[sourceKey]).trim();
      if (nextValue === prevValue) return;
      if (!nextValue) {
        payload[contractKey] = undefined;
        return;
      }
      if (sourceKey === 'pricePaid' || sourceKey === 'currentEstimatedValue') {
        const numeric = Number(nextValue);
        if (Number.isFinite(numeric)) {
          payload[contractKey] = numeric;
        }
        return;
      }
      payload[contractKey] = nextValue;
    };

    setIfChanged('AcquisitionType', 'acquisitionType', 'acquisitionType');
    setIfChanged('Condition', 'condition', 'condition');
    setIfChanged('Nickname', 'nickname', 'nickname');
    setIfChanged('PricePaid', 'pricePaid', 'pricePaid');
    setIfChanged('Currency', 'currency', 'currency');
    setIfChanged('CurrentEstimatedValue', 'currentEstimatedValue', 'currentEstimatedValue');
    setIfChanged('Location', 'location', 'location');
    setIfChanged('StorageReference', 'storageReference', 'storageReference');
    setIfChanged('Notes', 'notes', 'notes');
    setIfChanged('SpecialCharacteristics', 'specialCharacteristics', 'specialCharacteristics');

    if (Object.keys(payload).length === 0) return;

    // Hand off to the durable outbox: coalesces duplicate patches per target,
    // retries with exponential backoff, and clears the overlay on success.
    await enqueueMutation('user_collection.update', resolvedUserCollectionId, payload);
    emitInventoryRefresh('collections');
    emitInventoryRefresh('items');
    emitInventoryRefresh('wishlist');
    // Refresh activeCopy so the next inspector open shows updated values (not stale hydration).
    await reloadActiveCopy();
  }, [resolvedUserCollectionId, inventoryDrafts, activeCopy, reloadActiveCopy]);

  // ── image gallery handlers (mirror ItemInspector) ────────────────────────
  const pickAndUploadInventoryImage = useCallback(async (source: 'library' | 'camera') => {
    if (!resolvedUserCollectionId) {
      setActionError(t('inspectorMisc.inventoryCopyNotFound'));
      return;
    }
    setActionError(null);
    try {
      setUploadingInventoryImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error('Selector de imagen no disponible.');
      const permission = source === 'camera'
        ? await imagePicker.requestCameraPermissionsAsync()
        : await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error(source === 'camera' ? 'Se requiere permiso para la cámara.' : 'Se requiere permiso para acceder a fotos.');
      }
      const result = source === 'camera'
        ? await imagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true })
        : await imagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error(t('inspectorMisc.selectedImageReadFailed'));
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'collectionImage',
        EntityId: String(resolvedCollectionId || resolvedUserCollectionId),
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `collection-inventory-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });
      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      const nextImages = Array.from(new Set([...inventoryImages, url]));
      await inventoryApi.updateUserCollection(resolvedUserCollectionId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      setInventoryImages(nextImages);
      inventoryImageCopyIdRef.current = String(resolvedUserCollectionId);
      emitInventoryRefresh('collections');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageUploadFailed'));
    } finally {
      setUploadingInventoryImage(false);
    }
  }, [resolvedUserCollectionId, resolvedCollectionId, inventoryImages]);

  const setInventoryPrimary = useCallback(async (url: string) => {
    if (!resolvedUserCollectionId) return;
    if (!url || !inventoryImages.includes(url)) return;
    if (inventoryImages[0] === url) return;
    setActionError(null);
    const previous = inventoryImages;
    const nextImages = [url, ...inventoryImages.filter((u) => u !== url)];
    setInventoryImages(nextImages);
    try {
      await inventoryApi.updateUserCollection(resolvedUserCollectionId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      emitInventoryRefresh('collections');
    } catch (err) {
      setInventoryImages(previous);
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imagePrimaryChangeFailed'));
    }
  }, [resolvedUserCollectionId, inventoryImages]);

  const removeInventoryImage = useCallback(async (url: string) => {
    if (!resolvedUserCollectionId) return;
    const nextImages = inventoryImages.filter((u) => u !== url);
    if (nextImages.length === inventoryImages.length) return;
    setActionError(null);
    const previous = inventoryImages;
    setInventoryImages(nextImages);
    try {
      await inventoryApi.updateUserCollection(resolvedUserCollectionId, {
        InventoryPrimaryImageUrl: nextImages[0],
        InventoryImages: buildInventoryImageInputs(nextImages) as any,
      });
      emitInventoryRefresh('collections');
    } catch (err) {
      setInventoryImages(previous);
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageRemoveFailed'));
    }
  }, [resolvedUserCollectionId, inventoryImages]);

  // ── catalog image suggestion (governance flow) ───────────────────────────
  // The template image lives on the public Collection record. To change it,
  // the collector must submit a governance suggestion against the canonical
  // Collection.PrimaryImageUrl field. Mirrors the item-side implementation.
  const collectionRecord = (activeCopy as any)?.collection || (activeCopy as any)?.Collection || {};
  const templateImageUrl = String(
    collectionRecord?.PrimaryImageUrl
    || collectionRecord?.primaryImageUrl
    || collectionRecord?.ImageUrl
    || collectionRecord?.imageUrl
    || (activeCopy as any)?.imageUrl
    || (activeCopy as any)?.primaryImageUrl
    || '',
  ).trim();
  const [uploadingSuggestedImage, setUploadingSuggestedImage] = useState(false);

  const pickAndUploadSuggestedImage = useCallback(async (source: 'library' | 'camera') => {
    const targetCollectionId = String(resolvedCollectionId || '').trim();
    if (!targetCollectionId) {
      setActionError(t('inspectorMisc.collectionNotFoundForSuggestImage'));
      return;
    }
    setActionError(null);
    try {
      setUploadingSuggestedImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error('Selector de imagen no disponible.');
      const permission = source === 'camera'
        ? await imagePicker.requestCameraPermissionsAsync()
        : await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error(source === 'camera' ? 'Se requiere permiso para la cámara.' : 'Se requiere permiso para acceder a fotos.');
      }
      const result = source === 'camera'
        ? await imagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true })
        : await imagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9, base64: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error(t('inspectorMisc.selectedImageReadFailed'));
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'collectionImage',
        EntityId: targetCollectionId,
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `collection-template-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });
      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      await governanceApi.createSuggestion({
        EntityType: 'COLLECTION',
        TableName: 'Collection',
        FieldName: 'primaryImageUrl',
        EntityId: targetCollectionId,
        OldValue: String(templateImageUrl || '').trim() || 'none',
        NewValue: url,
        Payload: { primaryImageUrl: url, source: 'collector_suggestion' } as any,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.imageSuggestFailed'));
    } finally {
      setUploadingSuggestedImage(false);
    }
  }, [resolvedCollectionId, templateImageUrl]);

  /** Suggest an existing URL (e.g. one of the user's inventory images) as the
   *  new template cover. Uploads nothing — the URL is already in storage. */
  const suggestUrlAsCover = useCallback(async (url: string) => {
    const targetCollectionId = String(resolvedCollectionId || '').trim();
    const cleanUrl = String(url || '').trim();
    if (!targetCollectionId) {
      setActionError(t('inspectorMisc.collectionNotFoundForSuggestImage'));
      return;
    }
    if (!cleanUrl) {
      setActionError(t('inspectorMisc.noImageToSuggest'));
      return;
    }
    setActionError(null);
    try {
      setUploadingSuggestedImage(true);
      await governanceApi.createSuggestion({
        EntityType: 'COLLECTION',
        TableName: 'Collection',
        FieldName: 'primaryImageUrl',
        EntityId: targetCollectionId,
        OldValue: String(templateImageUrl || '').trim() || 'none',
        NewValue: cleanUrl,
        Payload: { primaryImageUrl: cleanUrl, source: 'collector_suggestion_existing' } as any,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('inspectorMisc.coverSuggestFailed'));
    } finally {
      setUploadingSuggestedImage(false);
    }
  }, [resolvedCollectionId, templateImageUrl]);

  const handleClose = useCallback(async (draftsOverride?: Partial<InventoryDrafts>) => {
    if (isSyncing) return;
    if (uploadingInventoryImage || uploadingSuggestedImage || isDistributing) {
      setActionError(t('inspectorMisc.galleryUploading'));
      return;
    }
    if (draftsOverride && Object.keys(draftsOverride).length > 0) {
      // Optimistically apply pending in-progress edit so local UI updates instantly.
      setInventoryDrafts((prev) => ({ ...prev, ...draftsOverride }) as InventoryDrafts);
    }
    setIsSyncing(true);
    try {
      await flushPendingChanges(draftsOverride);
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
    isDistributing,
    flushPendingChanges,
    onClose,
    t,
  ]);

  // ── governance suggestion for any plantilla field ──────────────────────
  // Tag, type, container, year, publisher, totalItems, etc. are catalog
  // metadata; collectors can propose corrections through governance — they do
  // NOT mutate the Collection record directly. The suggestion goes through the
  // standard voting/approval pipeline.
  const suggestCollectionField = useCallback(
    async (
      fieldName: string,
      oldValue: unknown,
      newValue: unknown,
      extraPayload?: Record<string, unknown>,
    ) => {
      const targetCollectionId = String(resolvedCollectionId || '').trim();
      if (!targetCollectionId) {
        setActionError(t('inspectorMisc.collectionNotFoundForSuggestChanges'));
        return;
      }
      const oldText = String(oldValue ?? '').trim() || 'none';
      const newText = String(newValue ?? '').trim();
      if (!newText || newText === oldText) return;
      setActionError(null);
      try {
        await governanceApi.createSuggestion({
          EntityType: 'COLLECTION',
          TableName: 'Collection',
          FieldName: fieldName,
          EntityId: targetCollectionId,
          OldValue: oldText,
          NewValue: newText,
          Payload: { [fieldName]: newValue, source: 'collector_suggestion', ...(extraPayload || {}) } as any,
        });
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t('inspectorMisc.suggestionSendFailed'));
        throw err;
      }
    },
    [resolvedCollectionId],
  );

  return {
    data,
    isLoading,
    actionError,
    copyIndex,
    setCopyIndex,
    copiesList,
    activeCopy,
    resolvedCollectionId,
    resolvedUserCollectionId,
    activeStatus,
    marketStatus,
    inventoryDrafts,
    hasBasicInventory,
    hasMarketValuation,
    hasInventoryImage,
    hasLocation,
    marketReadinessMissing,
    isMarketReady,
    unappraisedItemsCount,
    ownedItemsCount,
    inventoryImages,
    uploadingInventoryImage,
    pickAndUploadInventoryImage,
    setInventoryPrimary,
    removeInventoryImage,
    templateImageUrl,
    uploadingSuggestedImage,
    pickAndUploadSuggestedImage,
    suggestUrlAsCover,
    suggestCollectionField,
    canForTrade,
    canForSale,
    canForAuction,
    isAcquisitionTypeUnset,
    canDistribute,
    isDistributing,
    distributeBundlePrice,
    setInventoryDraft,
    refreshActiveCopy,
    updateMarketType,
    reloadActiveCopy,
    flushPendingChanges,
    isSyncing,
    handleClose,
  };
}
