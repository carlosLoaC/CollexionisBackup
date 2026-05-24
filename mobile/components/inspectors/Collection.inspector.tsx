/**
 * Collection.inspector
 *
 * Cleaned-up consumer view for a collection record. Two modes:
 *   - Inventory mode: the collector owns this record (UserCollection).
 *   - Wishlist mode:  read-only public catalog data + wishlist actions.
 *
 * Layout principles (per UX spec):
 *   1. Sticky header (image + actions). Body scrolls underneath.
 *   2. Image tap opens a horizontal carousel: index 0 = template (catalog),
 *      indices 1..N = inventory images. Add/Remove are inventory-only;
 *      Suggest is always available (when a collection is identified).
 *   3. NO section titles for the inventory data block — the badge over the
 *      image already tells the collector "this is mine".
 *   4. Market action buttons only render when ALL gate fields are present.
 *      Otherwise we show only the missing-fields checklist.
 *   5. Currency is a picker driven by ISO-4217 codes (geo helper), never a
 *      free-form text input.
 *   6. No standalone "Mis fotos" section — image management lives in the
 *      carousel modal.
 */

import { useCollectionInspector } from '@/common/hooks/useCollectionInspector';
import { useInspectorActions } from '@/common/hooks/useInspectorActions';
import type { WishlistChangedPatch } from '@/common/hooks/useItemInspector';
import { WishlistCommerceRow } from '@/components/features/WishlistCommerceRow';
import { InspectorActionsRow } from '@/components/inspectors/InspectorActionsRow';
import { TransferFlowSheet } from '@/components/inspectors/TransferFlowSheet';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { InspectorImageMorphContent, type MorphSlide } from '@/components/ui/InspectorImageMorphContent';
import { LocalLoadingOverlay } from '@/components/ui/LocalLoadingOverlay';
import { CoinStackIcon } from '@/components/ui/icons/CoinStackIcon';
import { Fonts, withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useGeographyOptions } from '@/hooks/use-geography-options';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { tEnum, tField } from '@/utils/inspector-i18n';
import { ImageSourceModal, type ImageSource } from '@/components/ui/ImageSourceModal';
import { tradingApi, wikiApi } from '@collexionis/lib';
import { localFirst, clearLocalSnapshot } from '@/utils/local-first-cache';
import {
  ensureTokensForActivation,
} from '@/utils/wishlist-token-gate';
import type { DisplayCollection } from '@collexionis/lib/models';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useWiki } from '@/contexts/WikiContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Origin = { x: number; y: number } | null;

type LegacyCollection = DisplayCollection & {
  [key: string]: unknown;
  Id?: string;
  Collection?: {
    Name?: string;
    Slug?: string;
    Description?: string;
    ImageUrl?: string;
    PrimaryImageUrl?: string;
    Year?: number;
    TotalItems?: number;
    Rarity?: string;
    PublisherName?: string;
    CollectionTagName?: string;
    TagName?: string;
  };
};

type CollectionInspectorProps = {
  visible: boolean;
  origin: Origin;
  collection?: DisplayCollection | null;
  userCollectionId?: string | null;
  collectionId?: string | null;
  copies?: DisplayCollection[];
  selectedCopyId?: string | null;
  wishlistEntryId?: string;
  wishlistTrackerEnabled?: boolean;
  wishlistAgentEnabled?: boolean;
  onWishlistChanged?: (patch?: WishlistChangedPatch) => void;
  onClose: () => void;
};

const COLLECTION_CONDITION_OPTIONS = [
  'FactorySealed', 'Mint', 'NearMint', 'Excellent', 'VeryGood', 'Good', 'Fair', 'Poor', 'Damaged',
] as const;

const COLLECTION_MARKET_FIELD_KEYS = [
  'condition',
  'acquisitionType',
  'currentEstimatedValue',
  'currency',
  'location',
  'inventoryImage',
] as const;

function formatInspectorValue(fieldKey: string, value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  const key = fieldKey.toLowerCase();
  if (key.includes('url') && raw.length > 50) {
    try {
      const url = new URL(raw);
      return `${url.host}${url.pathname.length > 26 ? `...${url.pathname.slice(-26)}` : url.pathname}`;
    } catch {
      return `${raw.slice(0, 24)}...${raw.slice(-18)}`;
    }
  }
  return raw;
}

function formatMoney(amount: unknown, currency: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return '—';
  return `${currency || ''} ${n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`.trim();
}

export function CollectionInspector({
  visible,
  origin,
  collection,
  userCollectionId = null,
  collectionId = null,
  copies = [],
  selectedCopyId = null,
  wishlistEntryId,
  wishlistTrackerEnabled,
  wishlistAgentEnabled,
  onWishlistChanged,
  onClose,
}: CollectionInspectorProps) {
  const palette = useThemePalette();
  const insets = useSafeAreaInsets();
  const { user, actorId } = useAuth();
  const { locale } = useI18n();
  const { t } = useI18n();
  const inspectorActions = useInspectorActions();
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const wiki = useWiki();
  const geo = useGeographyOptions(locale);

  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  // Anchored popover for enum/currency selectors. Position is measured in
  // window coordinates so the popover renders inside a top-level <Modal> and
  // never gets clipped by the inspector card.
  type EnumPopoverState = {
    options: readonly string[];
    current: string;
    onSelect: (value: string) => void;
    anchor: { x: number; y: number; width: number; height: number };
    enumKind?: 'acquisition' | 'condition' | 'status' | 'marketAction' | 'rarity';
  };
  const [enumPopover, setEnumPopover] = useState<EnumPopoverState | null>(null);

  // ── in-place image morph (expanded explorer) ──────────────────────────────
  const [imageExpanded, setImageExpanded] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const morphProgress = useRef(new Animated.Value(0)).current;
  // Pretty modal used to pick the source (gallery or camera) when the user
  // taps the "+" placeholder. Matches the rest of the app's modal language.
  const [imageSourceModalOpen, setImageSourceModalOpen] = useState(false);
  const [isAddingWishlist, setIsAddingWishlist] = useState(false);
  const [wishlistActionError, setWishlistActionError] = useState<string | null>(null);
  const [wishlistEntryIdState, setWishlistEntryIdState] = useState<string | null>(null);
  const [wishlistTrackerEnabledState, setWishlistTrackerEnabledState] = useState(false);
  const [wishlistAgentEnabledState, setWishlistAgentEnabledState] = useState(false);
  const [transferNotice, setTransferNotice] = useState<{ text: string; tone: 'info' | 'success' } | null>(null);
  const transferNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasInventoryMode = Boolean(userCollectionId || copies.length > 0);
  const hook = useCollectionInspector({
    visible,
    userCollectionId,
    collectionId,
    copies,
    selectedCopyId,
    onClose,
  });

  // ── animation ────────────────────────────────────────────────────────────
  const [isRendered, setIsRendered] = useState(visible);
  const [isClosing, setIsClosing] = useState(false);
  const scale = useRef(new Animated.Value(0.985)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const closeInspectorRef = useRef<() => Promise<void> | void>(() => {});

  const getOriginTransform = useCallback(() => {
    const screenWin = Dimensions.get('window');
    if (!origin) {
      return { x: 0, y: 42, scaleValue: 0 };
    }
    return {
      x: origin.x - screenWin.width / 2,
      y: origin.y - screenWin.height / 2,
      scaleValue: 0,
    };
  }, [origin]);

  const runOpenAnimation = useCallback(() => {
    const transform = getOriginTransform();
    translateX.setValue(transform.x);
    translateY.setValue(transform.y);
    scale.setValue(transform.scaleValue);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 340,
        easing: Easing.bezier(0.2, 0.9, 0.2, 1),
        useNativeDriver: true,
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 340,
        easing: Easing.bezier(0.2, 0.9, 0.2, 1),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 340,
        easing: Easing.bezier(0.2, 0.9, 0.2, 1),
        useNativeDriver: true,
      }),
    ]).start(() => setIsClosing(false));
  }, [getOriginTransform, opacity, scale, translateX, translateY]);

  const requestClose = useCallback(() => {
    if (isClosing) return;
    if (imageExpanded) {
      setImageExpanded(false);
      return;
    }
    setIsClosing(true);
    // Kick off flush + onClose immediately so edits persist even if the user
    // navigates away during the close animation.
    void closeInspectorRef.current();
    const transform = getOriginTransform();
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: transform.scaleValue,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateX, {
        toValue: transform.x,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: transform.y,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Snap the animated values to their final state and give the GPU
      // one frame to commit the empty (opacity=0, scale=0) layout BEFORE
      // unmounting the Modal. On Android, unmounting a Modal while its
      // last frame still shows a non-trivial backdrop opacity causes a
      // single-frame full-screen flash of the brand background color.
      // Deferring the unmount by one rAF tick eliminates that artifact.
      opacity.setValue(0);
      requestAnimationFrame(() => {
        setIsRendered(false);
        setIsClosing(false);
        // Defer parent unmount until after the close animation completes, so the
        // modal content stays visually stable for the full 260ms (no ghost
        // flicker from `collection`/`origin` being nulled mid-animation).
        onClose();
      });
    });
  }, [getOriginTransform, isClosing, opacity, scale, translateX, translateY, imageExpanded, onClose]);

  const prevVisibleRef = useRef(visible);
  const runOpenAnimationRef = useRef(runOpenAnimation);
  useEffect(() => { runOpenAnimationRef.current = runOpenAnimation; }, [runOpenAnimation]);

  useEffect(() => {
    const prev = prevVisibleRef.current;
    prevVisibleRef.current = visible;
    if (visible && !prev) {
      setIsRendered(true);
      requestAnimationFrame(() => runOpenAnimationRef.current());
      return;
    }
    if (!visible && prev && !isClosing) {
      setIsRendered(false);
    }
  }, [visible, isClosing]);

  // ── derived data ─────────────────────────────────────────────────────────
  const activeCollection = (hasInventoryMode ? hook.activeCopy : collection) as LegacyCollection | null;
  const collectionRecord = ((activeCollection as any)?.collection || (activeCollection as any)?.Collection || {}) as LegacyCollection['Collection'] & Record<string, unknown>;

  // The header image is always the template/catalog one when available; the
  // collector's inventory photos are reachable via the carousel modal.
  const templateImage = String(
    hook.templateImageUrl
    || (collectionRecord?.PrimaryImageUrl as string | undefined)
    || (collectionRecord?.ImageUrl as string | undefined)
    || activeCollection?.imageUrl
    || activeCollection?.primaryImageUrl
    || '',
  ).trim();
  const headerImage = templateImage || hook.inventoryImages[0] || '';

  const carouselImages = useMemo(() => {
    const list: Array<{ url: string; kind: 'template' | 'inventory' }> = [];
    if (templateImage) list.push({ url: templateImage, kind: 'template' });
    for (const url of hook.inventoryImages) {
      if (url && url !== templateImage) list.push({ url, kind: 'inventory' });
    }
    if (list.length === 0 && headerImage) list.push({ url: headerImage, kind: 'template' });
    return list;
  }, [templateImage, hook.inventoryImages, headerImage]);

  // ── morph slides + dimensions ──────────────────────────────────────────────
  const morphSlides = useMemo<MorphSlide[]>(
    () => carouselImages.map((it) => ({ url: it.url, kind: it.kind })),
    [carouselImages],
  );

  useEffect(() => {
    setActiveSlideIndex((prev) => {
      if (morphSlides.length === 0) return 0;
      return Math.max(0, Math.min(prev, morphSlides.length - 1));
    });
  }, [morphSlides.length]);

  // When the user adds a new inventory image while the inspector is open,
  // jump to the newly appended slide so the carousel reflects the upload
  // instead of staying on the previous index.
  const lastSlidesCountRef = useRef(morphSlides.length);
  useEffect(() => {
    const prev = lastSlidesCountRef.current;
    lastSlidesCountRef.current = morphSlides.length;
    if (!visible) return;
    if (morphSlides.length > prev) {
      setActiveSlideIndex(morphSlides.length - 1);
    }
  }, [morphSlides.length, visible]);

  useEffect(() => {
    if (!visible) return;
    setActiveSlideIndex(0);
    setImageExpanded(false);
    morphProgress.setValue(0);
  }, [visible, morphProgress]);

  const activeSlideUrl = morphSlides[activeSlideIndex]?.url || headerImage;

  const screenForMorph = Dimensions.get('window');
  const collapsedImageHeight = 272;
  const expandedImageHeight = Math.min(
    Math.round(screenForMorph.width * 0.96),
    Math.round(screenForMorph.height * 0.5),
  );
  const titlesBlockHeight = 56;
  const titleCollapsedTop = collapsedImageHeight - titlesBlockHeight - 16;
  const titleExpandedTop = expandedImageHeight + 14;

  useEffect(() => {
    Animated.timing(morphProgress, {
      toValue: imageExpanded ? 1 : 0,
      duration: 760,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [imageExpanded, morphProgress]);

  const headerMediaHeightAnim = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [collapsedImageHeight, expandedImageHeight],
  });
  const titlesTopAnim = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [titleCollapsedTop, titleExpandedTop],
  });
  const headerOverlayOpacityAnim = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const bodyOpacityAnim = morphProgress.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [1, 0.35, 0, 0],
  });
  const bodyTranslateYAnim = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 28],
  });
  const morphOpacityAnim = morphProgress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 1, 1],
  });
  const morphTranslateYAnim = morphProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [6, 0],
  });

  // Tag = nombre del tag (mundo / liga / etc). Tipo = CollectionType (la
  // categoría del catálogo, p.ej. "Stickers"). Editorial = publisher.
  // Contenedor = ContainerType (Album, Pack, etc.).
  const tagText = String(activeCollection?.tagName || (collectionRecord as any)?.TagName || '').trim();
  const typeText = String(
    (activeCollection as any)?.collection?.collectionTypeName ||
    (collectionRecord as any)?.CollectionTypeName ||
    (collectionRecord as any)?.collectionTypeName ||
    '',
  ).trim();
  const containerText = String(
    (activeCollection?.Collection as { ContainerType?: string } | undefined)?.ContainerType ||
    (collectionRecord as any)?.ContainerType ||
    '',
  ).trim();
  const publisherText = String(activeCollection?.PublisherName || activeCollection?.Collection?.PublisherName || (collectionRecord as any)?.PublisherName || '').trim();
  const templateCollectionName =
    (collectionRecord?.Name && String(collectionRecord.Name).trim()) ||
    (activeCollection?.Collection?.Name && String(activeCollection.Collection.Name).trim()) ||
    (activeCollection?.Nickname && String(activeCollection.Nickname).trim()) ||
    t('inspectorMisc.collectionSection');
  const description = String(collectionRecord?.Description || activeCollection?.Collection?.Description || '').trim();
  const rarity = String((collectionRecord?.Rarity as string | undefined) || activeCollection?.Collection?.Rarity || '').trim();
  const rarityLabel = rarity ? tEnum(t, 'rarity', rarity) : '';
  const slug = String((collectionRecord?.Slug as string | undefined) || activeCollection?.Collection?.Slug || '').trim();
  const itemsOwned = Number(activeCollection?.OwnedItemsCount ?? 0);
  const itemsTotal = Number(
    activeCollection?.TotalItemsCount ??
    activeCollection?.Collection?.TotalItems ??
    (collectionRecord?.TotalItems ?? 0),
  );
  const completion = Number(activeCollection?.CompletionPercentage ?? 0);
  const hasRelation = (activeCollection?.OwnedItemsCount != null && activeCollection.OwnedItemsCount > 0)
    || (activeCollection?.CompletionPercentage != null && activeCollection.CompletionPercentage > 0);
  const shouldBlockInspectorContent = hook.isLoading && hook.activeCopy == null;

  // ── wishlist hydration (catalog mode) ────────────────────────────────────
  useEffect(() => {
    if (!visible || hasInventoryMode) return;
    const userId = actorId || user?.id;
    const targetCollectionId = String(activeCollection?.id || activeCollection?.collectionId || '').trim();
    if (!userId || !targetCollectionId) return;

    let cancelled = false;
    const hydrateWishlistState = async () => {
      if (wishlistEntryId) {
        if (!cancelled) {
          setWishlistEntryIdState(String(wishlistEntryId));
          setWishlistTrackerEnabledState(Boolean(wishlistTrackerEnabled));
          setWishlistAgentEnabledState(Boolean(wishlistAgentEnabled));
        }
        return;
      }
      try {
        const check = await tradingApi.checkWishlistTarget(userId, 'collection', targetCollectionId);
        if (!check?.inWishlist) {
          if (!cancelled) {
            setWishlistEntryIdState(null);
            setWishlistTrackerEnabledState(false);
          }
          return;
        }
        const rows = await localFirst<any[]>({
          key: `@trading/wishlistEntries:${userId}`,
          fetcher: () => tradingApi.getMyWishlistEntries(userId) as Promise<any[]>,
          staleMs: 10 * 60_000,
        });
        const entry = rows.find((row: any) =>
          String(row?.targetType || '').toUpperCase() === 'COLLECTION' &&
          String(row?.targetId || '') === targetCollectionId,
        );
        if (!cancelled) {
          setWishlistEntryIdState(entry ? String(entry.id) : null);
          setWishlistTrackerEnabledState(Boolean(entry?.trackerEnabled));
          const ag = entry as { trackerAllowAutoBid?: boolean; trackerAllowAutoPurchase?: boolean; trackerAllowAutoTrade?: boolean } | undefined;
          setWishlistAgentEnabledState(Boolean(ag?.trackerAllowAutoBid || ag?.trackerAllowAutoPurchase || ag?.trackerAllowAutoTrade));
        }
      } catch {
        if (!cancelled) {
          setWishlistEntryIdState(null);
          setWishlistTrackerEnabledState(false);
        }
      }
    };

    void hydrateWishlistState();
    return () => { cancelled = true; };
  }, [visible, hasInventoryMode, wishlistEntryId, wishlistTrackerEnabled, wishlistAgentEnabled, actorId, user?.id, activeCollection?.id, activeCollection?.collectionId]);

  // ── edit handlers ────────────────────────────────────────────────────────
  const commitWikiEdit = async () => {
    const targetCollectionId = String(activeCollection?.collectionId || activeCollection?.id || '').trim();
    if (!targetCollectionId) { setEditingField(null); return; }
    try {
      await wikiApi.updateCollection(targetCollectionId, { description: editValue });
    } catch {
      // best effort
    } finally {
      setEditingField(null);
    }
  };

  const startEdit = (field: string, value: unknown) => {
    setEditingField(field);
    setEditValue(String(value ?? ''));
  };

  // Submits a governance suggestion for any catalog (plantilla) field. Closes
  // the inline editor regardless of outcome — errors surface via hook.actionError.
  const commitTemplateSuggestion = async (
    fieldName: string,
    oldValue: unknown,
    coerce: (v: string) => unknown = (v) => v,
  ) => {
    try {
      const next = coerce(editValue.trim());
      await hook.suggestCollectionField(fieldName, oldValue, next);
    } catch {
      // hook records actionError; nothing else to do.
    } finally {
      setEditingField(null);
      setEditValue('');
    }
  };

  const commitInventoryEdit = () => {
    if (!editingField) return;
    hook.setInventoryDraft(editingField, editValue);
    setEditingField(null);
    setEditValue('');
  };

  const handleInspectorClose = async () => {
    // Persist in-progress inventory inline edit before close flush.
    // Pass an override directly to handleClose so it doesn't rely on a stale
    // closure of inventoryDrafts (setState is async and would otherwise be lost).
    const override = (editingField
      && Object.prototype.hasOwnProperty.call(hook.inventoryDrafts || {}, editingField))
      ? { [editingField as keyof typeof hook.inventoryDrafts]: editValue }
      : undefined;
    if (override) {
      hook.setInventoryDraft(editingField as string, editValue);
      setEditingField(null);
      setEditValue('');
    }
    await hook.handleClose(override as any);
  };
  closeInspectorRef.current = handleInspectorClose;

  const showTransferNotice = useCallback((text: string, tone: 'info' | 'success' = 'info') => {
    if (transferNoticeTimerRef.current) {
      clearTimeout(transferNoticeTimerRef.current);
      transferNoticeTimerRef.current = null;
    }
    setTransferNotice({ text, tone });
    transferNoticeTimerRef.current = setTimeout(() => {
      setTransferNotice(null);
      transferNoticeTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (transferNoticeTimerRef.current) {
        clearTimeout(transferNoticeTimerRef.current);
      }
    };
  }, []);

  // ── wishlist actions ─────────────────────────────────────────────────────
  const handleAddToWishlist = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const targetCollectionId = String(activeCollection?.id || activeCollection?.collectionId || '').trim();
    if (!userId || !targetCollectionId) {
      setWishlistActionError(t('inspectorMisc.wishlistSignInRequired'));
      return;
    }
    try {
      setIsAddingWishlist(true);
      setWishlistActionError(null);
      const existing = await tradingApi.checkWishlistTarget(userId, 'collection', targetCollectionId);
      let createdId: string | null = null;
      if (!existing?.inWishlist) {
        const created = await tradingApi.addTargetToWishlistEntry(userId, 'collection', targetCollectionId);
        const nextWishlistId = created?.id;
        if (nextWishlistId) {
          createdId = String(nextWishlistId);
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
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setWishlistActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistAddFailed'));
    } finally {
      setIsAddingWishlist(false);
    }
  };

  const handleRemoveFromWishlist = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) {
      setWishlistActionError(t('inspectorMisc.wishlistRemoveMissing'));
      return;
    }
    try {
      setIsAddingWishlist(true);
      setWishlistActionError(null);
      await tradingApi.removeFromWishlist(entryId, userId);
      setWishlistEntryIdState(null);
      setWishlistTrackerEnabledState(false);
      onWishlistChanged?.({ kind: 'removed', wishlistId: entryId });
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setWishlistActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistRemoveFailed'));
    } finally {
      setIsAddingWishlist(false);
    }
  };

  const handleToggleTracker = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) {
      setWishlistActionError(t('inspectorMisc.wishlistTrackerMissing'));
      return;
    }
    const next = !wishlistTrackerEnabledState;
    if (next) {
      const gate = await ensureTokensForActivation(userId, 'advisor', t);
      if (!gate.ok) return;
    }
    try {
      setIsAddingWishlist(true);
      setWishlistActionError(null);
      await tradingApi.updateWishlistTracker(entryId, userId, { trackerEnabled: next });
      setWishlistTrackerEnabledState(next);
      onWishlistChanged?.({ kind: 'updated', wishlistId: entryId, trackerEnabled: next });
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setWishlistActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistTrackerFailed'));
    } finally {
      setIsAddingWishlist(false);
    }
  };

  const handleToggleAgent = async () => {
    if (isAddingWishlist) return;
    const userId = actorId || user?.id;
    const entryId = String(wishlistEntryIdState || '').trim();
    if (!userId || !entryId) {
      setWishlistActionError(t('inspectorMisc.wishlistTrackerMissing'));
      return;
    }
    const next = !wishlistAgentEnabledState;
    if (next) {
      const gate = await ensureTokensForActivation(userId, 'agent', t);
      if (!gate.ok) return;
    }
    try {
      setIsAddingWishlist(true);
      setWishlistActionError(null);
      await tradingApi.updateWishlistTracker(entryId, userId, {
        trackerAllowAutoBid: next,
        trackerAllowAutoPurchase: next,
        trackerAllowAutoTrade: next,
      });
      setWishlistAgentEnabledState(next);
      onWishlistChanged?.({ kind: 'updated', wishlistId: entryId, agentEnabled: next });
      emitInventoryRefresh('wishlist');
      void clearLocalSnapshot(`@trading/wishlistEntries:${userId}`);
    } catch (err) {
      setWishlistActionError(err instanceof Error ? err.message : t('inspectorMisc.wishlistTrackerFailed'));
    } finally {
      setIsAddingWishlist(false);
    }
  };

  // ── strict market gate UX (mirrors ItemInspector) ────────────────────────
  const marketActions = [
    {
      type: 'TRADE' as const,
      status: 'ForTrade',
      label: t('inspectorEnums.marketAction.Trade'),
      icon: 'swap-horizontal-outline' as const,
      pricingLabel: t('inspectorEnums.marketActionCost.free'),
      isFree: true,
    },
    {
      type: 'SALE' as const,
      status: 'ForSale',
      label: t('inspectorEnums.marketAction.Sale'),
      icon: 'pricetag-outline' as const,
      pricingLabel: t('inspectorEnums.marketActionCost.publishFrom'),
      isFree: false,
    },
    {
      type: 'AUCTION' as const,
      status: 'ForAuction',
      label: t('inspectorEnums.marketAction.Auction'),
      icon: 'gavel' as const,
      pricingLabel: t('inspectorEnums.marketActionCost.publishFrom'),
      isFree: false,
    },
  ];

  // Bundle-level PricePaid is editable: collectors can set a real acquisition
  // cost when they bought the collection as a whole. Rollups still come from
  // child items in `valueSummary`.
  const inventoryRows = [
    { key: 'nickname', label: tField(t, 'nickname'), editable: true, kind: 'text' as const },
    { key: 'currency', label: tField(t, 'currency'), editable: true, kind: 'currency' as const },
    { key: 'location', label: tField(t, 'location'), editable: true, kind: 'text' as const },
    { key: 'storageReference', label: tField(t, 'storageReference'), editable: true, kind: 'text' as const },
    { key: 'notes', label: tField(t, 'notes'), editable: true, kind: 'multiline' as const },
    { key: 'specialCharacteristics', label: tField(t, 'specialCharacteristics'), editable: true, kind: 'multiline' as const },
  ] as const;

  const currencyValue = String(hook.inventoryDrafts.currency || '').trim().toUpperCase();
  const currencyOptions = useMemo<string[]>(() => {
    const base = Array.isArray(geo.currencies) ? geo.currencies.slice() : [];
    if (currencyValue && !base.includes(currencyValue)) base.unshift(currencyValue);
    return base;
  }, [geo.currencies, currencyValue]);

  const renderEditCue = () => (
    <Ionicons name="create-outline" size={13} color={palette.pastelGold} />
  );

  // ── render: governance-suggested editable row ────────────────────────────
  // For plantilla fields (Tag, Tipo, Contenedor, Editorial, Año, Total, etc.):
  // editing posts a governance suggestion; the visible value does not change
  // until the suggestion is approved.
  const renderTemplateEditableRow = (
    label: string,
    fieldName: string,
    currentText: string,
    coerce: (v: string) => unknown = (v) => v,
  ) => {
    const editKey = `tpl:${fieldName}`;
    const isEditing = editingField === editKey;
    return (
      <View key={editKey} style={styles.fieldRow}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
        {isEditing ? (
          <TextInput
            style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
            value={editValue}
            onChangeText={setEditValue}
            onBlur={() => { void commitTemplateSuggestion(fieldName, currentText, coerce); }}
            onSubmitEditing={() => { void commitTemplateSuggestion(fieldName, currentText, coerce); }}
            autoFocus
            returnKeyType="done"
            keyboardType={fieldName === 'year' ? 'number-pad' : 'default'}
          />
        ) : (
          <TouchableOpacity style={styles.editTrigger} onPress={() => startEdit(editKey, currentText)}>
            <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>{currentText || '—'}</Text>
            {renderEditCue()}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  // ── render: enum dropdown row helper (anchored popover) ──────────────────
  const openEnumPopoverFromTarget = (
    target: any,
    options: readonly string[],
    current: string,
    onSelect: (value: string) => void,
    enumKind?: 'acquisition' | 'condition' | 'status' | 'marketAction',
  ) => {
    if (!target?.measureInWindow) return;
    target.measureInWindow((x: number, y: number, width: number, height: number) => {
      setEnumPopover({ options, current, onSelect, anchor: { x, y, width, height }, enumKind });
    });
  };

  const renderEnumRow = (rowKey: 'condition', label: string, options: readonly string[]) => {
    const enumKind: 'condition' = 'condition';
    const currentValue = hook.inventoryDrafts[rowKey] || '';
    const isDisabled = hook.isAcquisitionTypeUnset;
    return (
      <View key={rowKey} style={styles.fieldRow}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
        <TouchableOpacity
          style={[
            styles.enumButton,
            { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) },
            isDisabled && styles.disabledInput,
          ]}
          onPress={(e) => {
            if (isDisabled) return;
            const target = (e as any)?.currentTarget;
            openEnumPopoverFromTarget(
              target,
              options,
              currentValue,
              (value) => hook.setInventoryDraft(rowKey, value),
              enumKind,
            );
          }}
          disabled={isDisabled}
        >
          <Text style={[styles.fieldValue, { color: palette.ivoryWhite, flex: 0, textAlign: 'left', marginRight: 4 }]} numberOfLines={1}>{currentValue ? tEnum(t, enumKind, currentValue) : '—'}</Text>
          <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
        </TouchableOpacity>
      </View>
    );
  };

  // ── render: actions row (sticky) ─────────────────────────────────────────
  const renderActionsRow = () => {
    if (hasInventoryMode) {
      // Collection in active negotiation → swap market toggles for
      // cancel / view deals affordances. Mirrors Item inspector behavior.
      if (hook.activeStatus === 'Trading') {
        return (
          <View style={styles.stickyActions}>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionButton, {
                  flex: 1,
                  borderColor: withAlpha(palette.destructive, 0.6),
                  backgroundColor: withAlpha(palette.destructive, 0.12),
                  opacity: hook.isLoading ? 0.5 : 1,
                }]}
                onPress={() => hook.updateMarketType('TRADE', true)}
                disabled={hook.isLoading}
              >
                <View style={styles.actionButtonInner}>
                  <Ionicons name="close-circle-outline" size={14} color={palette.destructive} />
                  <Text style={[styles.actionButtonText, { color: palette.destructive }]}>
                    {t('inspectorActions.cancelNegotiation')}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, {
                  flex: 1,
                  borderColor: withAlpha(palette.pastelGold, 0.72),
                  backgroundColor: withAlpha(palette.pastelGold, 0.16),
                  opacity: hook.isLoading ? 0.5 : 1,
                }]}
                onPress={() => setTransferSheetOpen(true)}
                disabled={hook.isLoading}
              >
                <View style={styles.actionButtonInner}>
                  <Ionicons name="briefcase-outline" size={14} color={palette.pastelGold} />
                  <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>
                    {t('inspectorActions.viewDeals')}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
            {hook.actionError ? <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{hook.actionError}</Text> : null}
          </View>
        );
      }

      // STRICT gate: only render the buttons when ALL fields are present.
      if (hook.isMarketReady) {
        return (
          <View style={styles.stickyActions}>
            <View style={styles.actionRow}>
              {marketActions.map((btn) => {
                const isActive = hook.activeStatus === btn.status;
                return (
                  <TouchableOpacity
                    key={btn.type}
                    style={[styles.actionButton, {
                      flex: 1,
                      borderColor: isActive ? withAlpha(palette.pastelGold, 0.72) : withAlpha(palette.collectorBorderSoft, 0.5),
                      backgroundColor: isActive ? withAlpha(palette.pastelGold, 0.16) : withAlpha(palette.collectorSurfaceSoft, 0.7),
                    }]}
                    onPress={() => hook.updateMarketType(btn.type, isActive)}
                    disabled={hook.isLoading}
                  >
                    <View style={styles.actionButtonInner}>
                      {btn.icon === 'gavel' ? (
                        <MaterialCommunityIcons
                          name="gavel"
                          size={14}
                          color={isActive ? palette.pastelGold : palette.collectorTextMeta}
                        />
                      ) : (
                        <Ionicons
                          name={btn.icon}
                          size={14}
                          color={isActive ? palette.pastelGold : palette.collectorTextMeta}
                        />
                      )}
                      <Text style={[styles.actionButtonText, { color: isActive ? palette.pastelGold : palette.collectorTextMeta }]}>{btn.label}</Text>
                      <View
                        style={[
                          styles.actionCostChip,
                          {
                            borderColor: isActive
                              ? withAlpha(palette.pastelGold, 0.66)
                              : withAlpha(palette.collectorBorderSoft, 0.55),
                            backgroundColor: btn.isFree
                              ? withAlpha(palette.collectorAccent, 0.16)
                              : withAlpha(palette.collectorSurfaceSoft, 0.6),
                          },
                        ]}
                      >
                        {btn.isFree ? null : (
                          <CoinStackIcon
                            size={10}
                            color={isActive ? palette.pastelGold : palette.collectorTextMeta}
                          />
                        )}
                        <Text
                          style={[
                            styles.actionCostText,
                            {
                              color: btn.isFree
                                ? palette.collectorAccent
                                : isActive
                                  ? palette.pastelGold
                                  : palette.collectorTextMeta,
                            },
                          ]}
                        >
                          {btn.pricingLabel}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
            {hook.actionError ? <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{hook.actionError}</Text> : null}
          </View>
        );
      }

      // Not ready → show ONLY the missing-fields checklist (no disabled
      // buttons). Once everything is filled, the buttons appear.
      const goToUnappraised = () => {
        const cid = String(collectionId || activeCollection?.collectionId || activeCollection?.id || '').trim();
        const uid = String(userCollectionId || hook.resolvedUserCollectionId || '').trim();
        if (!cid && !uid) return;
        // Close the inspector immediately and navigate. We use `replace`
        // (instead of push) so it works whether we're already on
        // CollectionItems (param update) or coming from another screen.
        void handleInspectorClose();
        try {
          router.replace({
            pathname: '/(tabs)/CollectionItems' as any,
            params: {
              collectionId: cid,
              userCollectionId: uid,
              collectionName: String(activeCollection?.name || templateCollectionName || '').trim(),
              unappraisedOnly: '1',
            },
          });
        } catch {
          try { router.setParams({ unappraisedOnly: '1' } as any); } catch {}
        }
      };
      return (
        <View style={styles.stickyActions}>
          <View style={[styles.checklistBox, { borderColor: withAlpha(palette.collectorBorderSoft, 0.4), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.45) }]}>
            <Text style={[styles.checklistTitle, { color: palette.collectorTextHeading }]}>
              {t('inspectorMisc.missingFieldsTitle')}
            </Text>
            {hook.marketReadinessMissing.map((key) => {
              if (key === 'unappraisedItems') {
                const count = hook.unappraisedItemsCount;
                const label = t('inspectorMisc.unappraisedItemsLink').replace('{count}', String(count));
                const action = t('inspectorMisc.unappraisedItemsLinkAction');
                return (
                  <View key={key} style={styles.checklistRow}>
                    <Ionicons name="ellipse-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.85)} />
                    <Text style={[styles.checklistItem, { color: withAlpha(palette.collectorTextMeta, 0.95) }]}>
                      {label}
                      {' '}
                      <Text
                        onPress={goToUnappraised}
                        suppressHighlighting
                        style={{ color: palette.pastelGold, textDecorationLine: 'underline' }}
                      >
                        {action}
                      </Text>
                    </Text>
                  </View>
                );
              }
              return (
                <View key={key} style={styles.checklistRow}>
                  <Ionicons name="ellipse-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.85)} />
                  <Text style={[styles.checklistItem, { color: withAlpha(palette.collectorTextMeta, 0.95) }]}>
                    {COLLECTION_MARKET_FIELD_KEYS.includes(key as typeof COLLECTION_MARKET_FIELD_KEYS[number]) ? tField(t, key) : key}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      );
    }

    // Wishlist mode (no inventory record)
    return (
      <View style={styles.stickyActions}>
        <View style={styles.actionRow}>
          {wishlistEntryIdState ? (
            <View style={{ flex: 1 }}>
              <WishlistCommerceRow
                advisorEnabled={wishlistTrackerEnabledState}
                agentEnabled={wishlistAgentEnabledState}
                disabled={isAddingWishlist}
                onToggleAdvisor={handleToggleTracker}
                onToggleAgent={handleToggleAgent}
                onRemove={handleRemoveFromWishlist}
              />
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7), borderColor: withAlpha(palette.collectorBorderSoft, 0.5) }]}
              onPress={handleAddToWishlist}
              disabled={isAddingWishlist}
            >
              <Text style={[styles.actionButtonText, { color: palette.ivoryWhite }]}>{t('inspectorMisc.wishlistAdd')}</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: withAlpha(palette.pastelGold, 0.16), borderColor: withAlpha(palette.pastelGold, 0.62) }]}
            onPress={() => { void handleInspectorClose(); }}
            disabled={isAddingWishlist}
          >
            <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>{t('inspectorActions.done')}</Text>
          </TouchableOpacity>
        </View>
        {wishlistActionError ? <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{wishlistActionError}</Text> : null}
      </View>
    );
  };

  // ── render: inventory body (no titles) ───────────────────────────────────
  const renderInventoryBody = () => (
    <>
      {/* Block 1 — inventory data, inline, NO section title */}
      <View style={styles.bodyBlock}>
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'status')}</Text>
          <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{tEnum(t, 'status', hook.activeStatus || 'Active')}</Text>
        </View>

        {/* Tipo de adquisición — siempre visible, nunca editable (lo eligió el usuario al agregar la copia) */}
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'acquisitionType')}</Text>
          <Text style={[styles.fieldValue, { color: hook.isAcquisitionTypeUnset ? withAlpha(palette.pastelGold, 0.85) : palette.ivoryWhite }]} numberOfLines={1}>
            {hook.inventoryDrafts.acquisitionType ? tEnum(t, 'acquisition', hook.inventoryDrafts.acquisitionType) : '—'}
          </Text>
        </View>

        {hook.isAcquisitionTypeUnset ? (
          <View style={[styles.acquisitionLockBanner, { borderColor: withAlpha(palette.pastelGold, 0.45), backgroundColor: withAlpha(palette.pastelGold, 0.08) }]}>
            <Text style={[styles.acquisitionLockTitle, { color: palette.pastelGold }]}>
              {t('inspectorMisc.acquisitionRequiredTitle')}
            </Text>
            <Text style={[styles.acquisitionLockHint, { color: withAlpha(palette.collectorTextMeta, 0.95) }]}>
              {t('inspectorMisc.acquisitionRequiredHint')}
            </Text>
          </View>
        ) : null}

        {renderEnumRow('condition', tField(t, 'condition'), COLLECTION_CONDITION_OPTIONS as readonly string[])}

        {inventoryRows.map((row) => {
          // Currency uses a picker, not a text input.
          if (row.kind === 'currency') {
            return (
              <View key={row.key} style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                <TouchableOpacity
                  style={[
                    styles.enumButton,
                    { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) },
                    hook.isAcquisitionTypeUnset && styles.disabledInput,
                  ]}
                  onPress={(e) => {
                    if (hook.isAcquisitionTypeUnset) return;
                    const target = (e as any)?.currentTarget;
                    openEnumPopoverFromTarget(
                      target,
                      currencyOptions,
                      currencyValue,
                      (value) => hook.setInventoryDraft('currency', value),
                    );
                  }}
                  disabled={hook.isAcquisitionTypeUnset}
                >
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite, flex: 0, textAlign: 'left', marginRight: 4 }]} numberOfLines={1}>{currencyValue || '—'}</Text>
                  <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                </TouchableOpacity>
              </View>
            );
          }

          return (
            <View key={row.key} style={styles.fieldRow}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
              {editingField === row.key ? (
                <TextInput
                  style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                  value={editValue}
                  onChangeText={setEditValue}
                  onBlur={commitInventoryEdit}
                  onSubmitEditing={commitInventoryEdit}
                  autoFocus
                  returnKeyType="done"
                  multiline={row.kind === 'multiline'}
                />
              ) : (
                <TouchableOpacity
                  style={[styles.editTrigger, hook.isAcquisitionTypeUnset && styles.disabledInput]}
                  onPress={() => {
                    if (hook.isAcquisitionTypeUnset) return;
                    startEdit(row.key, hook.inventoryDrafts[row.key]);
                  }}
                  disabled={hook.isAcquisitionTypeUnset}
                >
                  <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                    {formatInspectorValue(row.key, hook.inventoryDrafts[row.key])}
                  </Text>
                  {renderEditCue()}
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>

      {/* Block 2 — General (template + progress data, WITH section title) */}
      <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
        <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.general')}</Text>
        <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

        {renderTemplateEditableRow(tField(t, 'name'), 'name', templateCollectionName)}
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'collectionId')}</Text>
          <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>
            {String((activeCollection as any)?.collectionId || (collectionRecord as any)?.id || activeCollection?.id || '').trim() || '—'}
          </Text>
        </View>
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'slug')}</Text>
          <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.55) }]} numberOfLines={1}>
            {slug || '—'}
          </Text>
        </View>
        {renderTemplateEditableRow(tField(t, 'tag'), 'collectionTagId', tagText)}
        {renderTemplateEditableRow(tField(t, 'type'), 'collectionTypeId', typeText)}
        {renderTemplateEditableRow(tField(t, 'containerType'), 'containerType', containerText)}
        {renderTemplateEditableRow(tField(t, 'publisher'), 'publisherId', publisherText)}
        {renderTemplateEditableRow(
          tField(t, 'year'),
          'year',
          Number(collectionRecord?.Year ?? activeCollection?.year ?? 0) > 0
            ? String(collectionRecord?.Year ?? activeCollection?.year)
            : '',
          (v) => {
            const n = Number(v);
            return Number.isFinite(n) && n > 0 ? n : null;
          },
        )}
        {rarity ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'rarity')}</Text><Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{rarityLabel}</Text></View> : null}
        {description ? (
          <View style={[styles.fieldRow, { alignItems: 'flex-start' }]}>
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'description')}</Text>
            <Text style={[styles.fieldValue, { color: withAlpha(palette.ivoryWhite, 0.78), textAlign: 'right', lineHeight: 18, flexShrink: 1 }]} numberOfLines={6}>{description}</Text>
          </View>
        ) : null}

        {/* Progress lives here (per UX: inventory + progress are the same thing).
          *  Order: Total -> Obtenidos -> Faltantes -> Repetidas -> Completado.
          *  Narrative: cuántos hay, cuántos tengo, cuántos me faltan, cuántos repetidos. */}
        {/* Total = totalItems del catálogo (plantilla). Editable vía governance. */}
        {renderTemplateEditableRow(
          tField(t, 'total'),
          'totalItems',
          itemsTotal > 0 ? String(itemsTotal) : '—',
          (v) => {
            const n = Number(v);
            return Number.isFinite(n) && n > 0 ? n : null;
          },
        )}
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'owned')}</Text>
          <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{itemsOwned}</Text>
        </View>
        {(() => {
          const missing = Number(
            (activeCollection as any)?.missingItemsCount ??
            Math.max(0, itemsTotal - itemsOwned),
          );
          const value = Number.isFinite(missing) && missing >= 0 ? missing : 0;
          return (
            <View style={styles.fieldRow}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'missing')}</Text>
              <Text style={[styles.fieldValue, { color: value > 0 ? withAlpha(palette.pastelGold, 0.85) : palette.ivoryWhite }]}>{String(value)}</Text>
            </View>
          );
        })()}
        {(() => {
          // Repetidas = filas de UserItem por encima de la primera por cada item.
          // Contrato inventory (PascalCase): `CopiesCount`. Fuente única de verdad.
          const repeated = Number(activeCollection?.CopiesCount ?? 0);
          const value = Number.isFinite(repeated) && repeated >= 0 ? repeated : 0;
          return (
            <View style={styles.fieldRow}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'repeated')}</Text>
              <Text style={[styles.fieldValue, { color: value > 0 ? withAlpha(palette.ivoryWhite, 0.92) : withAlpha(palette.ivoryWhite, 0.55) }]}>{String(value)}</Text>
            </View>
          );
        })()}
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'completed')}</Text>
          <Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{Number.isFinite(completion) ? completion : 0}%</Text>
        </View>
      </View>

      {/* Block 3 — Económica
        *  - "Pagado" + "Estimado" del usuario son derivados (suma de items y eventos
        *     de compra). Se muestran en solo lectura, NO se editan aquí.
        *  - "Total pagado" / "Total estimado" son el rollup de mi propio inventario.
        *  - Min/Max/Promedio/Mediana/Último valor pagado son métricas globales del
        *     catálogo (Collection.marketPrice*) y se omiten cuando no hay datos.
        */}
      <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
        <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.economic')}</Text>
        <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

        {/* Política: TODAS las filas se muestran SIEMPRE. Si la métrica no
            existe, se renderiza el placeholder "—". El usuario debe ver el
            esqueleto completo del inspector aunque la DB esté vacía. */}
        {(() => {
          const EMPTY = '—';
          const vs: any = (activeCollection as any)?.valueSummary || {};
          const ms: any = (activeCollection as any)?.marketStatus || {};
          const stats: any = collectionRecord || {};
          const statCurrency = String(stats.MarketPriceCurrency || currencyValue || '').trim();
          const lastCurrency = String(stats.LastTransactionCurrency || statCurrency).trim();
          const fmtMoney = (v: any, c: string): string =>
            v != null ? formatMoney(v, c) : EMPTY;
          const fmtNum = (v: any): string =>
            v != null && Number.isFinite(Number(v)) ? String(Number(v)) : EMPTY;
          const fmtDate = (raw: any): string => {
            if (!raw) return EMPTY;
            try { return new Date(raw).toLocaleDateString(locale); } catch { return EMPTY; }
          };
          const fmtDuration = (secs: any): string => {
            const n = Number(secs);
            if (!Number.isFinite(n) || n <= 0) return EMPTY;
            const days = Math.floor(n / 86400);
            if (days >= 1) return t('inspectorMisc.durationDays', { count: days });
            const hours = Math.floor(n / 3600);
            if (hours >= 1) return t('inspectorMisc.durationHours', { count: hours });
            const mins = Math.max(1, Math.floor(n / 60));
            return t('inspectorMisc.durationMinutes', { count: mins });
          };
          const closedNum = Number(stats.ClosedListingsCount ?? 0);
          const totalDurationSecs = stats.TotalListingDurationSeconds;
          const avgDurationText =
            closedNum > 0 && totalDurationSecs != null && Number(totalDurationSecs) > 0
              ? fmtDuration(Number(totalDurationSecs) / closedNum)
              : EMPTY;
          const forSale = Number(stats.ListingsForSaleCount ?? 0);
          const forTrade = Number(stats.ListingsForTradeCount ?? 0);
          const forAuction = Number(stats.ListingsForAuctionCount ?? 0);
          const activeTotal = forSale + forTrade + forAuction;
          const copiesInMarketText = activeTotal > 0
            ? `${activeTotal}  (💵 ${forSale}  🤝 ${forTrade}  🔨 ${forAuction})`
            : EMPTY;
          const wCount = Number(stats.WishlistCount ?? 0);
          const advCount = Number(stats.AdvisorTrackedCount ?? 0);
          const wishlistText = wCount > 0
            ? (advCount > 0 ? `${wCount}  (🔔 ${advCount})` : String(wCount))
            : EMPTY;
          const sampleCount = Number(stats.MarketPriceCount ?? 0);
          const sampleText = sampleCount > 0
            ? t('inspectorMisc.statSampleRecords', { count: sampleCount })
            : EMPTY;
          const Row = ({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) => (
            <View style={styles.fieldRow}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
              <Text style={[styles.fieldValue, { color: valueColor || palette.ivoryWhite }]}>{value}</Text>
            </View>
          );
          return (
            <>
              {/* Mi inventario (rollup del usuario) */}
              <Row label={t('inspectorMisc.bundlePaid')} value={fmtMoney((activeCollection as any)?.pricePaid, currencyValue)} />
              <Row label={tField(t, 'totalPaid')} value={fmtMoney(vs.totalPricePaid, currencyValue)} />
              <Row label={tField(t, 'totalEstimated')} value={fmtMoney(vs.totalEstimatedValue, currencyValue)} />
              <Row label={t('inspectorActions.appraisedItems')} value={fmtNum(vs.appraisedItemsCount)} />
              <Row label={t('inspectorActions.unappraisedItems')} value={fmtNum(vs.unappraisedItemsCount)} />
              <Row label={t('inspectorMisc.bundledItems')} value={fmtNum(vs.bundledItemsCount)} />

              {/* Distribution CTA — only shown when there are unevaluated bundled items
                  and a bundle price is set. Non-mandatory: user taps when ready. */}
              {vs.unevaluatedBundledItemsCount != null && Number(vs.unevaluatedBundledItemsCount) > 0 && (
                <View style={[styles.distributeBanner, { borderColor: withAlpha(palette.pastelGold, 0.45), backgroundColor: withAlpha(palette.pastelGold, 0.09) }]}>
                  <Text style={[styles.distributeBannerText, { color: withAlpha(palette.collectorTextMeta, 0.95) }]}>
                    {t('inspectorMisc.distributeBannerHint', { count: Number(vs.unevaluatedBundledItemsCount) })}
                  </Text>
                  <View style={styles.distributeButtonRow}>
                    <TouchableOpacity
                      style={[styles.distributeButton, { borderColor: withAlpha(palette.pastelGold, 0.6), backgroundColor: withAlpha(palette.pastelGold, 0.14) }, hook.isDistributing && { opacity: 0.55 }]}
                      onPress={() => { void hook.distributeBundlePrice(false); }}
                      disabled={hook.isDistributing || !hook.canDistribute}
                    >
                      <Text style={[styles.distributeButtonText, { color: palette.pastelGold }]}>
                        {hook.isDistributing ? t('inspectorMisc.distributing') : t('inspectorMisc.distributeApply')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.distributeButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.45), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.55) }, hook.isDistributing && { opacity: 0.55 }]}
                      onPress={() => { void hook.distributeBundlePrice(true); }}
                      disabled={hook.isDistributing}
                    >
                      <Text style={[styles.distributeButtonText, { color: withAlpha(palette.ivoryWhite, 0.7) }]}>
                        {t('inspectorMisc.distributeForce')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Estadísticas globales del catálogo */}
              <Row label={t('inspectorMisc.statMin')} value={fmtMoney(stats.MarketPriceMin, statCurrency)} />
              <Row label={t('inspectorMisc.statMax')} value={fmtMoney(stats.MarketPriceMax, statCurrency)} />
              <Row label={t('inspectorMisc.statAverage')} value={fmtMoney(stats.MarketPriceAvg, statCurrency)} />
              <Row label={t('inspectorMisc.statMedian')} value={fmtMoney(stats.MarketPriceMedian, statCurrency)} />
              <Row label={t('inspectorMisc.statLastPaid')} value={fmtMoney(stats.LastTransactionPrice, lastCurrency)} valueColor={palette.pastelGold} />
              <Row label={t('inspectorMisc.statDate')} value={fmtDate(stats.LastTransactionAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
              <Row label={t('inspectorMisc.statSample')} value={sampleText} valueColor={withAlpha(palette.collectorTextMeta, 0.9)} />

              {/* Inventario en circulación (live counters) */}
              <Row label={t('inspectorMisc.totalCopiesReported')} value={fmtNum(stats.TotalCopiesReported)} />
              <Row label={t('inspectorMisc.copiesInMarket')} value={copiesInMarketText} />
              <Row label={t('inspectorMisc.wishlistCount')} value={wishlistText} />

              {/* Ciclo de vida de mercado */}
              <Row label={t('inspectorMisc.listingsCreatedCount')} value={fmtNum(stats.ListingsCreatedCount)} />
              <Row label={t('inspectorMisc.listingsRemovedCount')} value={fmtNum(stats.ListingsRemovedCount)} />
              <Row label={t('inspectorMisc.closedListingsCount')} value={fmtNum(stats.ClosedListingsCount)} />
              <Row label={t('inspectorMisc.avgListingDuration')} value={avgDurationText} />
              <Row label={t('inspectorMisc.firstListingAt')} value={fmtDate(stats.FirstListingAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
              <Row label={t('inspectorMisc.lastListingAt')} value={fmtDate(stats.LastListingAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
              <Row label={t('inspectorMisc.firstDelistAt')} value={fmtDate(stats.FirstDelistAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
              <Row label={t('inspectorMisc.lastDelistAt')} value={fmtDate(stats.LastDelistAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />

              {/* Estado de mercado del usuario */}
              <Row label={t('inspectorMisc.salePrice')} value={fmtMoney(ms.salePrice, currencyValue)} valueColor={palette.pastelGold} />
              <Row label={t('inspectorMisc.auctionMinimum')} value={fmtMoney(ms.auctionMinimum, currencyValue)} valueColor={palette.pastelGold} />
            </>
          );
        })()}

      </View>
    </>
  );

  // ── render: catalog body (wishlist mode) ─────────────────────────────────
  const renderCatalogBody = () => (
    <>
      <View style={styles.bodyBlock}>
        <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.general')}</Text>
        <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
        {tagText ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'tag')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{tagText}</Text></View> : null}
        {typeText ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'type')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{typeText}</Text></View> : null}
        {containerText ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'containerType')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{containerText}</Text></View> : null}
        {publisherText ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'publisher')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]} numberOfLines={1}>{publisherText}</Text></View> : null}
        {activeCollection?.year ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'year')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(activeCollection.year)}</Text></View> : null}
        {rarity ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'rarity')}</Text><Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{rarityLabel}</Text></View> : null}
        {itemsTotal > 0 ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{t('inspectorMisc.totalItems')}</Text><Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{String(itemsTotal)}</Text></View> : null}
        {description ? (
          <View style={[styles.fieldRow, { alignItems: 'flex-start' }]}>
            <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'description')}</Text>
            {editingField === 'description' ? (
              <TextInput
                style={[styles.descriptionInput, { color: palette.collectorTextBody, borderColor: withAlpha(palette.pastelGold, 0.45), flex: 1.4 }]}
                value={editValue}
                onChangeText={setEditValue}
                onBlur={commitWikiEdit}
                onSubmitEditing={commitWikiEdit}
                autoFocus
                multiline
                returnKeyType="done"
              />
            ) : (
              <TouchableOpacity style={[styles.descriptionEditTrigger, { flex: 1.4 }]} onPress={() => startEdit('description', description)}>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.collectorTextBody, 0.95), textAlign: 'right', lineHeight: 18, flexShrink: 1 }]} numberOfLines={8}>{description}</Text>
                {renderEditCue()}
              </TouchableOpacity>
            )}
          </View>
        ) : null}
      </View>

      {hasRelation ? (
        <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
          <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.myRelation')}</Text>
          <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
          {activeCollection?.CopiesCount != null ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{t('inspectorMisc.copies')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(activeCollection.CopiesCount)}</Text></View> : null}
          {activeCollection?.OwnedItemsCount != null ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{t('inspectorMisc.ownedItems')}</Text><Text style={[styles.fieldValue, { color: palette.collectorTextHeading }]}>{String(activeCollection.OwnedItemsCount)}</Text></View> : null}
          {activeCollection?.MissingItemsCount != null ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'missing')}</Text><Text style={[styles.fieldValue, { color: withAlpha(palette.pastelGold, 0.85) }]}>{String(activeCollection.MissingItemsCount)}</Text></View> : null}
          {activeCollection?.CompletionPercentage != null ? <View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{tField(t, 'completed')}</Text><Text style={[styles.fieldValue, { color: palette.pastelGold }]}>{String(activeCollection.CompletionPercentage)}%</Text></View> : null}
        </View>
      ) : null}
    </>
  );

  return (
    <Modal visible={isRendered} transparent animationType="none" hardwareAccelerated onRequestClose={requestClose}>
      <View style={styles.overlay} pointerEvents="box-none">
        <Animated.View style={[styles.backdrop, { opacity }]} pointerEvents="box-none">
          <TouchableOpacity
            style={[StyleSheet.absoluteFillObject, { backgroundColor: withAlpha(palette.background, 0.72) }]}
            activeOpacity={1}
            onPress={requestClose}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.cardShell,
            {
              backgroundColor: palette.collectorSurface,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.65),
              opacity,
              transform: [{ scale }, { translateX }, { translateY }],
            },
          ]}
        >
          {/* ── Sticky header (image) ── */}
          <Animated.View style={[styles.headerMedia, { height: headerMediaHeightAnim }]}>
            <TouchableOpacity
              style={styles.headerImagePressable}
              activeOpacity={0.9}
              onPress={() => {
                if (!headerImage && carouselImages.length === 0) return;
                if (!imageExpanded) {
                  setImageExpanded(true);
                  void hook.refreshActiveCopy();
                }
              }}
            >
              {activeSlideUrl ? (
                <CachedImage source={{ uri: activeSlideUrl }} style={styles.headerImage} resizeMode="cover" />
              ) : (
                <View style={[styles.headerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]}>
                  {hasInventoryMode ? (
                    <TouchableOpacity
                      style={[styles.emptyAddButton, { borderColor: withAlpha(palette.pastelGold, 0.72), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.86) }]}
                      disabled={hook.uploadingInventoryImage}
                      onPress={() => setImageSourceModalOpen(true)}
                    >
                      <Ionicons name="add" size={20} color={palette.pastelGold} />
                    </TouchableOpacity>
                  ) : (
                    <Ionicons name="albums-outline" size={24} color={withAlpha(palette.ivoryWhite, 0.6)} />
                  )}
                </View>
              )}
            </TouchableOpacity>

            <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: headerOverlayOpacityAnim }]} pointerEvents="none">
              <LinearGradient
                colors={[withAlpha(palette.obsidianBlack, 0.96), withAlpha(palette.obsidianBlack, 0.58), 'transparent']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={[styles.headerGradientTop, { height: Math.max(88, insets.top + 62) }]}
                pointerEvents="none"
              />
              <LinearGradient
                colors={['transparent', withAlpha(palette.collectorSurface, 0.94)]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.headerGradientBottom}
                pointerEvents="none"
              />
            </Animated.View>

            <View style={[styles.topSafeRail, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
              <TouchableOpacity
                style={[
                  styles.closeBtn,
                  styles.closeBtnElevated,
                  {
                    backgroundColor: withAlpha(palette.obsidianBlack, 0.74),
                    borderColor: withAlpha(palette.ivoryWhite, 0.14),
                  },
                ]}
                onPress={requestClose}
              >
                <Ionicons name="close" size={16} color={palette.ivoryWhite} />
              </TouchableOpacity>
            </View>

            {hasInventoryMode && hook.copiesList.length > 1 ? (
              <Animated.View style={[styles.copyNav, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.68), opacity: headerOverlayOpacityAnim }]} pointerEvents={imageExpanded ? 'none' : 'auto'}>
                <TouchableOpacity onPress={() => hook.setCopyIndex((hook.copyIndex - 1 + hook.copiesList.length) % hook.copiesList.length)} style={styles.copyButton} disabled={hook.isLoading}>
                  <Ionicons name="chevron-back" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
                <Text style={[styles.copyLabel, { color: palette.ivoryWhite }]}>{hook.copyIndex + 1}/{hook.copiesList.length}</Text>
                <TouchableOpacity onPress={() => hook.setCopyIndex((hook.copyIndex + 1) % hook.copiesList.length)} style={styles.copyButton} disabled={hook.isLoading}>
                  <Ionicons name="chevron-forward" size={16} color={palette.ivoryWhite} />
                </TouchableOpacity>
              </Animated.View>
            ) : null}

          </Animated.View>

          {/* ── BODY + MORPH STACK ── */}
          <View style={styles.afterHeader}>
            <Animated.View
              style={[styles.bodyLayer, { opacity: bodyOpacityAnim, transform: [{ translateY: bodyTranslateYAnim }] }]}
              pointerEvents={imageExpanded ? 'none' : 'auto'}
            >
              {/* ── Sticky actions ── */}
              {renderActionsRow()}
          {transferNotice ? (
            <View
              style={[
                styles.inlineNotice,
                {
                  borderColor: withAlpha(
                    transferNotice.tone === 'success' ? palette.pastelGold : palette.collectorBorderSoft,
                    transferNotice.tone === 'success' ? 0.62 : 0.5,
                  ),
                  backgroundColor: withAlpha(
                    transferNotice.tone === 'success' ? palette.pastelGold : palette.collectorSurfaceSoft,
                    transferNotice.tone === 'success' ? 0.14 : 0.78,
                  ),
                },
              ]}
            >
              <Ionicons
                name={transferNotice.tone === 'success' ? 'checkmark-circle-outline' : 'information-circle-outline'}
                size={14}
                color={transferNotice.tone === 'success' ? palette.pastelGold : palette.collectorTextMeta}
              />
              <Text
                style={[
                  styles.inlineNoticeText,
                  { color: transferNotice.tone === 'success' ? palette.pastelGold : palette.collectorTextMeta },
                ]}
                numberOfLines={2}
              >
                {transferNotice.text}
              </Text>
            </View>
          ) : null}

          {/* ── Scrollable body ── */}
          <ScrollView style={styles.consolePanel} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {hasInventoryMode ? renderInventoryBody() : renderCatalogBody()}

            {/* ── Universal inspector action stack (rendered at the BOTTOM) ── */}
            <InspectorActionsRow
              enabled={hasInventoryMode ? ['wiki', 'transfer', 'report', 'delete'] : ['wiki', 'report']}
              busyAction={inspectorActions.busyAction}
              onWiki={(() => {
                const id = String(
                  (collectionRecord as any)?.id
                    || (activeCollection as any)?.collectionId
                    || (activeCollection as any)?.id
                    || '',
                );
                if (!id) return undefined;
                return () => {
                  wiki.openEntity({ type: 'collection', id });
                  router.push('/(tabs)/Wiki' as any);
                };
              })()}
              onReport={(() => {
                const id = String(
                  (collectionRecord as any)?.id
                    || (activeCollection as any)?.collectionId
                    || (activeCollection as any)?.id
                    || '',
                );
                if (!id) return undefined;
                return async (reason) => {
                  await inspectorActions.submitReport({ entityType: 'COLLECTION', entityId: id }, reason);
                };
              })()}
              onTransfer={
                hasInventoryMode && userCollectionId
                  ? () => setTransferSheetOpen(true)
                  : undefined
              }
              onDelete={
                hasInventoryMode && userCollectionId
                  ? async () => {
                      const ok = await inspectorActions.deleteUserCollection(userCollectionId);
                      if (ok) {
                        emitInventoryRefresh();
                        void handleInspectorClose();
                      } else if (inspectorActions.actionError) {
                        Alert.alert(t('common.errorTitle'), inspectorActions.actionError);
                      }
                    }
                  : undefined
              }
            />
          </ScrollView>
            </Animated.View>

            {/* ── EXPANDED IMAGE EXPLORER (carousel + actions) ── */}
            <Animated.View
              style={[
                styles.morphLayer,
                {
                  opacity: morphOpacityAnim,
                  transform: [{ translateY: morphTranslateYAnim }],
                  backgroundColor: palette.collectorSurface,
                },
              ]}
              pointerEvents={imageExpanded ? 'auto' : 'none'}
            >
              <InspectorImageMorphContent
                slides={morphSlides}
                activeIndex={activeSlideIndex}
                onChangeIndex={setActiveSlideIndex}
                canManageInventory={hasInventoryMode}
                progress={morphProgress}
                onSuggestCover={(url) => hook.suggestUrlAsCover(url)}
                onPickAndSuggestCover={(source) => hook.pickAndUploadSuggestedImage(source)}
                onAddImage={(source) => hook.pickAndUploadInventoryImage(source)}
                onRemoveImage={(url) => hook.removeInventoryImage(url)}
                onReportImage={async (_url, reason) => {
                  const id = String(
                    (collectionRecord as any)?.id
                    || (activeCollection as any)?.collectionId
                    || (activeCollection as any)?.id
                    || '',
                  );
                  if (!id) return;
                  await inspectorActions.submitReport({ entityType: 'COLLECTION', entityId: id }, reason);
                }}
                uploadingSuggested={hook.uploadingSuggestedImage}
                uploadingInventory={hook.uploadingInventoryImage}
                reportingImage={inspectorActions.busyAction === 'report'}
                errorText={hook.actionError}
              />
            </Animated.View>
          </View>

          {/* ── Floating titles (always visible across morph) ── */}
          <Animated.View
            style={[styles.titlesFloating, { top: titlesTopAnim }]}
            pointerEvents="none"
          >
            {activeCollection?.nickname ? (
              <Text style={[styles.headerBannerPrimary, { color: withAlpha(palette.ivoryWhite, imageExpanded ? 0.95 : 0.85), fontFamily: Fonts.sans }]} numberOfLines={1}>{String(activeCollection.nickname)}</Text>
            ) : null}
            <View style={[styles.headerRule, { backgroundColor: withAlpha(palette.pastelGold, 0.52) }]} />
            <Text style={[styles.headerBannerSecondary, { color: withAlpha(palette.ivoryWhite, imageExpanded ? 0.82 : 0.66), fontFamily: Fonts.sans }]} numberOfLines={1}>{templateCollectionName}</Text>
          </Animated.View>

          <LocalLoadingOverlay
            visible={shouldBlockInspectorContent || hook.isSyncing}
            style={styles.hydrationOverlay}
            blockTouches
          />
        </Animated.View>

        {/* ── Anchored enum popover ──
          *  Renders a small picker docked at the field's screen position.
          *  Direction (above vs below the trigger) is chosen based on the
          *  available vertical space so the panel never gets clipped by the
          *  screen edges. Tap outside to dismiss.
          */}
        <Modal
          visible={!!enumPopover}
          transparent
          animationType="fade"
          onRequestClose={() => setEnumPopover(null)}
        >
          {(() => {
            if (!enumPopover) return null;
            const { x, y, width: aw, height: ah, } = enumPopover.anchor;
            const POPOVER_WIDTH = Math.max(aw, 160);
            const POPOVER_MAX_HEIGHT = 260;
            const MARGIN = 8;
            const screenWin = Dimensions.get('window');
            // Decide vertical direction: prefer below; flip up if it would overflow.
            const spaceBelow = screenWin.height - (y + ah) - MARGIN;
            const spaceAbove = y - MARGIN;
            const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
            const popoverHeight = Math.min(
              POPOVER_MAX_HEIGHT,
              openUp ? spaceAbove : spaceBelow,
              enumPopover.options.length * 38 + 12,
            );
            const top = openUp ? Math.max(MARGIN, y - popoverHeight - 4) : y + ah + 4;
            // Clamp left so the popover does not exit the viewport.
            const desiredLeft = x;
            const maxLeft = screenWin.width - POPOVER_WIDTH - MARGIN;
            const left = Math.max(MARGIN, Math.min(desiredLeft, maxLeft));
            return (
              <>
                <TouchableOpacity
                  style={StyleSheet.absoluteFillObject}
                  activeOpacity={1}
                  onPress={() => setEnumPopover(null)}
                />
                <View
                  style={[
                    styles.popoverPanel,
                    {
                      top,
                      left,
                      width: POPOVER_WIDTH,
                      maxHeight: popoverHeight,
                      borderColor: withAlpha(palette.collectorBorderSoft, 0.55),
                      backgroundColor: withAlpha(palette.collectorSurface, 0.98),
                    },
                  ]}
                >
                  <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                    {enumPopover.options.map((option) => {
                      const selected = enumPopover.current === option;
                      return (
                        <TouchableOpacity
                          key={option}
                          style={[styles.enumVerticalItem, selected ? { backgroundColor: withAlpha(palette.pastelGold, 0.18) } : null]}
                          onPress={() => {
                            enumPopover.onSelect(option);
                            setEnumPopover(null);
                          }}
                        >
                          <Text style={[styles.enumVerticalItemText, { color: selected ? palette.pastelGold : palette.ivoryWhite }]} numberOfLines={1}>{enumPopover.enumKind ? tEnum(t, enumPopover.enumKind, option) : option}</Text>
                          {selected ? <Ionicons name="checkmark" size={13} color={palette.pastelGold} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </>
            );
          })()}
        </Modal>
      </View>

      <TransferFlowSheet
        visible={transferSheetOpen}
        onClose={() => setTransferSheetOpen(false)}
        collectionId={String((activeCollection as any)?.collectionId || (collectionRecord as any)?.id || '')}
        excludeUserCollectionId={userCollectionId ?? null}
        onSelectCollection={async (targetUserCollectionId) => {
          if (!userCollectionId) return;
          const { ok, movedCount } = await inspectorActions.moveDuplicates(userCollectionId, targetUserCollectionId);
          if (ok) {
            emitInventoryRefresh();
            if (movedCount > 0) {
              showTransferNotice(`${t('inspectorActions.moveDuplicatesDone')} (${movedCount})`, 'success');
            } else {
              showTransferNotice(t('inspectorActions.moveDuplicatesEmpty'), 'info');
            }
          } else if (inspectorActions.actionError) {
            throw new Error(inspectorActions.actionError);
          }
        }}
        onSelectRecipient={async (recipientActorId) => {
          if (!userCollectionId) return;
          const ok = await inspectorActions.giftUserCollection(userCollectionId, recipientActorId);
          if (ok) {
            emitInventoryRefresh();
          } else if (inspectorActions.actionError) {
            throw new Error(inspectorActions.actionError);
          }
        }}
        assetType="USER_COLLECTION"
        assetRecordId={String(userCollectionId || '')}
        onConsumed={() => emitInventoryRefresh()}
      />

      <ImageSourceModal
        visible={imageSourceModalOpen}
        onClose={() => setImageSourceModalOpen(false)}
        onPick={(source: ImageSource) => {
          void hook.pickAndUploadInventoryImage(source);
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject },
  cardShell: { width: '100%', height: '100%', maxHeight: '100%', borderRadius: 0, borderWidth: 0, overflow: 'hidden' },

  /* ── Header ── */
  headerMedia: { height: 272, width: '100%' },
  headerImage: { width: '100%', height: '100%' },
  headerPlaceholder: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  emptyAddButton: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerImagePressable: { width: '100%', height: '100%' },
  headerGradientTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerGradientBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 172 },
  topSafeRail: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14, alignItems: 'flex-end' },
  headerTitles: { position: 'absolute', left: 18, right: 58, bottom: 14, gap: 4 },
  headerBannerPrimary: { fontSize: 10, letterSpacing: 2.6, textTransform: 'uppercase' },
  headerBannerSecondary: { fontSize: 13, letterSpacing: 0.35, textTransform: 'uppercase' },
  headerRule: { width: 36, height: 1.5, borderRadius: 99 },
  copyNav: { position: 'absolute', right: 14, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14 },
  copyButton: { paddingHorizontal: 3, paddingVertical: 2 },
  copyLabel: { fontSize: 11, fontWeight: '600' },
  closeBtn: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  closeBtnElevated: { position: 'relative', top: 0, right: 0, width: 38, height: 38, borderRadius: 19 },

  /* ── Sticky actions row ── */
  stickyActions: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionButton: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  actionButtonText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  actionButtonInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionCostChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  actionCostText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.2 },
  actionErrorText: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  inlineNotice: {
    marginHorizontal: 14,
    marginTop: -2,
    marginBottom: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineNoticeText: { flex: 1, fontSize: 12, lineHeight: 16, fontWeight: '600' },

  /* ── Body ── */
  consolePanel: { borderTopWidth: 1, flex: 1 },
  afterHeader: { flex: 1, position: 'relative' },
  bodyLayer: { flex: 1 },
  morphLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    paddingTop: 76,
  },
  titlesFloating: {
    position: 'absolute',
    left: 18,
    right: 58,
    gap: 4,
  },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 10 },
  bodyBlock: { paddingHorizontal: 6, paddingVertical: 12, gap: 12 },
  bodyBlockTop: { borderTopWidth: 1 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  sectionDivider: { height: 1 },

  /* ── Field rows ── */
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 26, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 9.5, letterSpacing: 1.1, textTransform: 'uppercase', flex: 0.9, paddingTop: 2 },
  fieldValue: { fontSize: 12, fontWeight: '600', flex: 1.1, textAlign: 'right' },
  compactFieldValue: { fontFamily: 'monospace', letterSpacing: 0.1 },

  /* ── Enum dropdowns ── */
  enumButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  enumInlineWrap: { flex: 1.2 },
  enumInlineList: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'flex-end', paddingLeft: 4 },
  enumChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  enumChipText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },

  /* ── Edit ── */
  editCue: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  editTrigger: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1.1, justifyContent: 'flex-end' },
  editInput: { fontSize: 12, borderBottomWidth: 1, paddingVertical: 3, paddingHorizontal: 4, flex: 1.1, textAlign: 'right' },
  descriptionEditTrigger: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, justifyContent: 'flex-end' },
  descriptionInput: { fontSize: 14, lineHeight: 22, borderBottomWidth: 1, paddingVertical: 2, textAlign: 'right' },

  /* ── Strict-gate checklist ── */
  checklistBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  checklistTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checklistItem: { fontSize: 12, fontWeight: '500' },

  acquisitionLockBanner: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  acquisitionLockTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  acquisitionLockHint: { fontSize: 12, fontWeight: '500', lineHeight: 17 },
  disabledInput: { opacity: 0.46 },

  /* ── Bundle distribution banner ── */
  distributeBanner: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 8, marginTop: 6 },
  distributeBannerText: { fontSize: 12, fontWeight: '500', lineHeight: 17 },
  distributeButtonRow: { flexDirection: 'row', gap: 8 },
  distributeButton: { flex: 1, borderWidth: 1, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 10, alignItems: 'center' },
  distributeButtonText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },

  hydrationOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 30, backgroundColor: 'rgba(0,0,0,0.35)' },

  /* ── Image carousel modal ── */
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerBackdrop: { ...StyleSheet.absoluteFillObject },
  viewerCard: { borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 12, gap: 10, alignItems: 'center' },
  viewerImageFlex: { borderRadius: 10 },
  viewerPlaceholder: { borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewerPlaceholderText: { fontSize: 14 },
  viewerKindBadge: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  viewerKindBadgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  carouselDots: { flexDirection: 'row', gap: 6, marginTop: 4 },
  carouselDot: { width: 8, height: 8, borderRadius: 4 },
  viewerActionRow: { flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' },
  viewerActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  viewerActionIconBtn: { width: 32, height: 32, borderWidth: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  viewerActionText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  viewerCloseX: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', zIndex: 10 },

  /* ── Vertical enum list ── */
  enumVerticalList: { flex: 1.2, borderWidth: 1, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 4 },
  enumVerticalItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  enumVerticalItemText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  enumVerticalCancel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' },
  enumVerticalCancelText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3 },

  /* ── Wiki link row ── */
  wikiLinkRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  wikiLinkText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },

  /* ── Anchored popover ── */
  popoverPanel: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 4,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
