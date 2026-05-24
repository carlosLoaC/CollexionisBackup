/**
 * ItemInspector
 *
 * Purely presentational component — receives typed props, renders UI.
 * ALL business logic lives in useItemInspector (mobile/common/hooks/useItemInspector.ts).
 *
 * Props use typed DisplayItem[] — no raw API responses, no readField fallbacks.
 */
import { useInspectorActions } from '@/common/hooks/useInspectorActions';
import { WishlistCommerceRow } from '@/components/features/WishlistCommerceRow';
import { InspectorActionsRow } from '@/components/inspectors/InspectorActionsRow';
import { TransferFlowSheet } from '@/components/inspectors/TransferFlowSheet';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { InspectorImageMorphContent, type MorphSlide } from '@/components/ui/InspectorImageMorphContent';
import { LocalLoadingOverlay } from '@/components/ui/LocalLoadingOverlay';
import { CoinStackIcon } from '@/components/ui/icons/CoinStackIcon';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useWiki } from '@/contexts/WikiContext';
import { useGeographyOptions } from '@/hooks/use-geography-options';
import {
  useItemInspector,
  ITEM_ACQUISITION_OPTIONS,
  ITEM_CONDITION_OPTIONS,
  type TemplateItem,
} from '@/common/hooks/useItemInspector';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { tEnum, tField } from '@/utils/inspector-i18n';
import { ImageSourceModal, type ImageSource } from '@/components/ui/ImageSourceModal';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { DisplayItem } from '@collexionis/lib/models';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── Types ────────────────────────────────────────────────────────────────────

type Origin = { x: number; y: number } | null;

type ItemInspectorProps = {
  visible: boolean;
  origin: Origin;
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
  onWishlistChanged?: () => void;
  onAddToCollection?: () => void;
  onCopyDeleted?: (copyId: string) => void;
  onClose: () => void;
};

// ─── Helpers (presentation only) ─────────────────────────────────────────────

function compactUrl(raw: string): string {
  if (raw.length <= 52) return raw;
  try {
    const url = new URL(raw);
    const path = url.pathname.length > 26 ? `...${url.pathname.slice(-26)}` : url.pathname;
    return `${url.host}${path}`;
  } catch {
    return `${raw.slice(0, 24)}...${raw.slice(-18)}`;
  }
}

function formatFieldValue(fieldKey: string, value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === 'none') return '—';
  const key = fieldKey.toLowerCase();
  const compact = key.includes('url') || key.includes('storagereference') || /^https?:\/\//i.test(raw);
  return compact ? compactUrl(raw) : raw;
}

// Field keys used in the market-readiness checklist; resolved via i18n at render.
const MARKET_FIELD_KEYS = [
  'condition',
  'pricePaid',
  'currentEstimatedValue',
  'currency',
  'location',
  'inventoryImage',
] as const;

// ─── Component ───────────────────────────────────────────────────────────────

export function ItemInspector({
  visible,
  origin,
  item,
  copies,
  selectedCopyId,
  hydratingCopy,
  collectionName,
  wishlistEntryId,
  wishlistTrackerEnabled,
  wishlistAgentEnabled,
  wishlistTargetId,
  wishlistTargetType,
  onWishlistChanged,
  onAddToCollection,
  onCopyDeleted,
  onClose,
}: ItemInspectorProps) {
  const palette = useThemePalette();
  const insets = useSafeAreaInsets();
  const { t, locale } = useI18n();
  const geo = useGeographyOptions(locale);
  const wiki = useWiki();
  const inspectorActions = useInspectorActions();
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  type EnumPopoverState = {
    key: 'acquisitionType' | 'condition' | 'currency' | 'isChase' | 'isPromo' | 'isError';
    options: readonly string[];
    current: string;
    onSelect: (value: string) => void;
    anchor: { x: number; y: number; width: number; height: number };
    enumKind?: 'status' | 'acquisition' | 'condition';
  };
  const [enumPopover, setEnumPopover] = useState<EnumPopoverState | null>(null);

  // ── in-place image morph (expanded explorer) ──────────────────────────────
  const [imageExpanded, setImageExpanded] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const morphProgress = useRef(new Animated.Value(0)).current;
  // Pretty modal used to pick the source (gallery or camera) when the user
  // taps the "+" placeholder. Replaces the OS-native Alert which doesn't
  // match the rest of the app's modal language.
  const [imageSourceModalOpen, setImageSourceModalOpen] = useState(false);

  // ── logic hook ────────────────────────────────────────────────────────────
  const insp = useItemInspector({
    visible, item, copies, selectedCopyId, hydratingCopy, collectionName,
    wishlistEntryId, wishlistTrackerEnabled, wishlistAgentEnabled, wishlistTargetId, wishlistTargetType,
    onWishlistChanged, onCopyDeleted, onClose,
  });

  // ── animation ─────────────────────────────────────────────────────────────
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
    // If user is in expanded image-explorer mode, collapse first instead of closing.
    if (imageExpanded) {
      setImageExpanded(false);
      return;
    }
    setIsClosing(true);
    // Kick off flush + onClose immediately so edits persist even if the user
    // navigates away during the close animation. The animation runs in parallel.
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
        // Defer parent unmount until after the close animation completes,
        // so the modal content stays visually stable for the full 260ms
        // (no ghost flicker from `item`/`copies`/`origin` being nulled
        // mid-animation).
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
      // false -> true: open
      setIsRendered(true);
      requestAnimationFrame(() => runOpenAnimationRef.current());
      return;
    }
    if (!visible && prev && !isClosing) {
      // true -> false without an in-flight close animation: just unmount
      setIsRendered(false);
    }
  }, [visible, isClosing]);

  const {
    activeCopy, copyIndex, hasMultipleCopies, cycleCopy,
    name, numberText, imageUrl, nickname, effectiveStatus,
    isOwned, isHydratingCopy, isWishlistMode,
    hasBasicInventory, hasValuation, canForTrade, canForSale, canForAuction,
    hasInventoryImage, hasLocation, marketReadinessMissing, isMarketReady,
    marketStats,
    isLoading, actionError,
    updateStatus,
    inventoryDrafts, editingField, editValue,
    setEditValue, startEdit, commitEdit, commitEnum,
    templateDrafts, templateEntityVersionId, templateEditingField, templateEditValue,
    setTemplateEditValue, startTemplateEdit, commitTemplateSuggestion,
    wishlistEntryId: wishlistEntryIdState, wishlistTrackerEnabled: wishlistTrackerEnabledState, wishlistAgentEnabled: wishlistAgentEnabledState,
    addToWishlist, removeFromWishlist, toggleWishlistTracker, toggleWishlistAgent,
    siblingVersions, siblingVersionsLoading, siblingVersionPending, toggleSiblingVersionWishlist,
    inventoryImages, localImageUrl,
    uploadingInventoryImage, uploadingSuggestedImage,
    pickAndUploadInventoryImage, pickAndUploadSuggestedImage, suggestUrlAsCover,
    setInventoryPrimary, removeInventoryImage,
    isDeleting, deleteConfirmVisible, setDeleteConfirmVisible, deleteItem,
    isSyncing,
    handleClose,
  } = insp;
  closeInspectorRef.current = handleClose;

  const rawTemplateImageUrl =
    templateDrafts.imageUrl
    || (activeCopy as any)?.item?.imageUrl
    || item?.imageUrl
    || '';
  const templateImageUrl = String(rawTemplateImageUrl === 'none' ? '' : rawTemplateImageUrl).trim();
  const displayImageUrl = localImageUrl || imageUrl || inventoryImages[0] || templateImageUrl;
  const currencyValue = String(inventoryDrafts.currency || '').trim().toUpperCase();
  const itemIdValue = String(item?.id || activeCopy?.ItemId || (activeCopy as any)?.item?.id || '').trim();
  const rawSlug = templateDrafts.slug || item?.slug || (activeCopy as any)?.item?.slug || '';
  const itemSlugValue = String(rawSlug === 'none' ? '' : rawSlug).trim();
  const collectionIdValue = String(
    item?.collectionId
    || (activeCopy as any)?.collectionId
    || (activeCopy as any)?.item?.collectionId
    || (activeCopy as any)?.item?.collection?.id
    || '',
  ).trim();
  const currencyOptions = useMemo<string[]>(() => {
    const base = Array.isArray(geo.currencies) ? geo.currencies.slice() : [];
    if (currencyValue && !base.includes(currencyValue)) base.unshift(currencyValue);
    return base;
  }, [geo.currencies, currencyValue]);

  // ── morph slides + dimensions ──────────────────────────────────────────────
  const morphSlides = useMemo<MorphSlide[]>(() => {
    const list: MorphSlide[] = [];
    const tpl = String(templateImageUrl || '').trim();
    if (tpl) list.push({ url: tpl, kind: 'template' });
    const seen = new Set<string>();
    for (const url of inventoryImages) {
      const clean = String(url || '').trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      list.push({ url: clean, kind: 'inventory' });
    }
    return list;
  }, [templateImageUrl, inventoryImages]);

  // Pick the slide matching the current displayed image when the inspector opens.
  const initialMorphIndex = useMemo(() => {
    if (!displayImageUrl) return 0;
    const idx = morphSlides.findIndex((s) => s.url === displayImageUrl);
    return idx >= 0 ? idx : 0;
  }, [displayImageUrl, morphSlides]);

  // Keep activeSlideIndex in range when slides change.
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

  // Initialize active slide to the displayed image when inspector opens.
  // IMPORTANT: react only to the `visible` open transition, not to
  // `initialMorphIndex` changes — otherwise uploading a new inventory image
  // (which mutates morphSlides → initialMorphIndex) would collapse the
  // expanded carousel back to its compact state mid-flow.
  const prevVisibleForMorphRef = useRef(false);
  useEffect(() => {
    const prev = prevVisibleForMorphRef.current;
    prevVisibleForMorphRef.current = visible;
    if (!visible || prev) return;
    setActiveSlideIndex(initialMorphIndex);
    setImageExpanded(false);
    morphProgress.setValue(0);
    // initialMorphIndex/morphProgress are intentionally read but not
    // declared as deps to avoid re-running on slide mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const activeSlideUrl = morphSlides[activeSlideIndex]?.url || displayImageUrl;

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
  const formatBooleanLabel = (value: string) => {
    const normalized = String(value || '').trim().toLowerCase();
    if (normalized === 'true') return t('inspectorMisc.booleanTrue');
    if (normalized === 'false') return t('inspectorMisc.booleanFalse');
    return '—';
  };

  const renderEditCue = () => (
    <Ionicons name="create-outline" size={13} color={palette.pastelGold} />
  );

  const marketActions = [
    {
      status: 'ForTrade' as const,
      label: t('inspectorEnums.marketAction.Trade'),
      icon: 'swap-horizontal-outline' as const,
      canActivate: canForTrade,
      pricingLabel: t('inspectorEnums.marketActionCost.free'),
      isFree: true,
    },
    {
      status: 'ForSale' as const,
      label: t('inspectorEnums.marketAction.Sale'),
      icon: 'pricetag-outline' as const,
      canActivate: canForSale,
      pricingLabel: t('inspectorEnums.marketActionCost.publishFrom'),
      isFree: false,
    },
    {
      status: 'ForAuction' as const,
      label: t('inspectorEnums.marketAction.Auction'),
      icon: 'gavel' as const,
      canActivate: canForAuction,
      pricingLabel: t('inspectorEnums.marketActionCost.publishFrom'),
      isFree: false,
    },
  ];
  const shouldBlockInspectorContent = Boolean(isHydratingCopy || isLoading);

  const renderActionsRow = () => {
    if (isOwned) {
      // When the copy is in active negotiation, market toggles are unsafe
      // (changing status mid-deal corrupts pending offers). Replace the row
      // with: cancel negotiation (back to Active) + view current deals.
      if (effectiveStatus === 'Trading') {
        const canActOnTrade = Boolean(activeCopy?.Id) && !isLoading;
        return (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.actionButton,
                {
                  flex: 1,
                  borderColor: withAlpha(palette.destructive, 0.6),
                  backgroundColor: withAlpha(palette.destructive, 0.12),
                  opacity: canActOnTrade ? 1 : 0.5,
                },
              ]}
              onPress={() => { void updateStatus('Active'); }}
              disabled={!canActOnTrade}
            >
              <View style={styles.actionButtonInner}>
                <Ionicons name="close-circle-outline" size={14} color={palette.destructive} />
                <Text style={[styles.actionButtonText, { color: palette.destructive }]}>
                  {t('inspectorActions.cancelNegotiation')}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionButton,
                {
                  flex: 1,
                  borderColor: withAlpha(palette.pastelGold, 0.72),
                  backgroundColor: withAlpha(palette.pastelGold, 0.16),
                  opacity: canActOnTrade ? 1 : 0.5,
                },
              ]}
              onPress={() => setTransferSheetOpen(true)}
              disabled={!canActOnTrade}
            >
              <View style={styles.actionButtonInner}>
                <Ionicons name="briefcase-outline" size={14} color={palette.pastelGold} />
                <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>
                  {t('inspectorActions.viewDeals')}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        );
      }

      if (isMarketReady) {
        return (
          <View style={styles.actionRow}>
            {marketActions.map((btn) => {
              const isActive = effectiveStatus === btn.status;
              const isDisabled = isLoading || (!isActive && !btn.canActivate);
              return (
                <TouchableOpacity
                  key={btn.status}
                  style={[
                    styles.actionButton,
                    {
                      flex: 1,
                      borderColor: isActive
                        ? withAlpha(palette.pastelGold, 0.72)
                        : withAlpha(palette.collectorBorderSoft, 0.5),
                      backgroundColor: isActive
                        ? withAlpha(palette.pastelGold, 0.16)
                        : withAlpha(palette.collectorSurfaceSoft, 0.7),
                      opacity: isDisabled ? 0.5 : 1,
                    },
                  ]}
                  onPress={() => { void updateStatus(isActive ? 'Active' : btn.status); }}
                  disabled={isDisabled}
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
                    <Text style={[styles.actionButtonText, { color: isActive ? palette.pastelGold : palette.collectorTextMeta }]}>
                      {btn.label}
                    </Text>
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
        );
      }

      return (
        <View
          style={[
            styles.checklistBox,
            {
              borderColor: withAlpha(palette.collectorBorderSoft, 0.4),
              backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.45),
            },
          ]}
        >
          <Text style={[styles.checklistTitle, { color: palette.collectorTextHeading }]}>
            {t('inspectorMisc.missingFieldsTitle')}
          </Text>
          {marketReadinessMissing.map((key) => (
            <View key={key} style={styles.checklistRow}>
              <Ionicons name="ellipse-outline" size={11} color={withAlpha(palette.collectorTextMeta, 0.85)} />
              <Text style={[styles.checklistItem, { color: withAlpha(palette.collectorTextMeta, 0.95) }]}>
                {MARKET_FIELD_KEYS.includes(key as typeof MARKET_FIELD_KEYS[number])
                  ? tField(t, key === 'inventoryImage' ? 'inventoryImageRequired' : key)
                  : key}
              </Text>
            </View>
          ))}
        </View>
      );
    }

    return (
      <>
        <View style={styles.actionRow}>
          {onAddToCollection && (
            <TouchableOpacity
              style={[styles.actionButton, { flex: 1, backgroundColor: withAlpha(palette.pastelGold, 0.14), borderColor: withAlpha(palette.pastelGold, 0.52) }]}
              onPress={onAddToCollection}
              disabled={isLoading}
            >
              <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>{t('inspectorMisc.add')}</Text>
            </TouchableOpacity>
          )}
          {wishlistEntryIdState ? (
            <View style={{ flex: 1 }}>
              <WishlistCommerceRow
                advisorEnabled={wishlistTrackerEnabledState}
                agentEnabled={wishlistAgentEnabledState}
                disabled={isLoading}
                onToggleAdvisor={() => { void toggleWishlistTracker(); }}
                onToggleAgent={() => { void toggleWishlistAgent(); }}
                onRemove={() => { void removeFromWishlist(); }}
              />
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.actionButton, { flex: 1, backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7), borderColor: withAlpha(palette.collectorBorderSoft, 0.5) }]}
              onPress={() => { void addToWishlist(); }}
              disabled={isLoading}
            >
              <Text style={[styles.actionButtonText, { color: palette.ivoryWhite }]}>{t('inspectorMisc.wishlistAdd')}</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: withAlpha(palette.pastelGold, 0.16), borderColor: withAlpha(palette.pastelGold, 0.62) }]}
            onPress={() => { void handleClose(); }}
            disabled={isLoading}
          >
            <Text style={[styles.actionButtonText, { color: palette.pastelGold }]}>{t('inspectorActions.done')}</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  };

  const renderEconomicBody = () => {
    const EMPTY = '—';
    const fmtMoney = (v: number | null, c: string | null): string => {
      if (v == null) return EMPTY;
      const cur = String(c || currencyValue || '').trim();
      return cur ? `${v.toLocaleString()} ${cur}` : v.toLocaleString();
    };
    const fmtNum = (v: number | null): string =>
      v != null && Number.isFinite(v) ? String(v) : EMPTY;
    const fmtDate = (raw: string | null): string => {
      if (!raw) return EMPTY;
      try { return new Date(raw).toLocaleDateString(locale); } catch { return EMPTY; }
    };
    const Row = ({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) => (
      <View style={styles.fieldRow}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</Text>
        <Text style={[styles.fieldValue, { color: valueColor || palette.ivoryWhite }]}>{value}</Text>
      </View>
    );
    const statCurrency = marketStats.priceCurrency || currencyValue;
    const lastCurrency = marketStats.lastTransactionCurrency || statCurrency;
    const sampleText = marketStats.priceCount > 0
      ? t('inspectorMisc.statSampleRecords', { count: marketStats.priceCount })
      : EMPTY;
    const forSale = Number(marketStats.listingsForSaleCount ?? 0);
    const forTrade = Number(marketStats.listingsForTradeCount ?? 0);
    const forAuction = Number(marketStats.listingsForAuctionCount ?? 0);
    const activeTotal = forSale + forTrade + forAuction;
    const copiesInMarketText = activeTotal > 0
      ? `${activeTotal}  (💵 ${forSale}  🤝 ${forTrade}  🔨 ${forAuction})`
      : EMPTY;
    const wishlistText = Number(marketStats.wishlistCount ?? 0) > 0
      ? (Number(marketStats.advisorTrackedCount ?? 0) > 0
        ? `${marketStats.wishlistCount}  (🔔 ${marketStats.advisorTrackedCount})`
        : String(marketStats.wishlistCount))
      : EMPTY;
    const avgDurationText = (() => {
      const total = Number(marketStats.totalListingDurationSeconds ?? 0);
      const closed = Number(marketStats.closedListingsCount ?? 0);
      if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(closed) || closed <= 0) return EMPTY;
      const avg = total / closed;
      const days = Math.floor(avg / 86400);
      if (days >= 1) return t('inspectorMisc.durationDays', { count: days });
      const hours = Math.floor(avg / 3600);
      if (hours >= 1) return t('inspectorMisc.durationHours', { count: hours });
      const mins = Math.max(1, Math.floor(avg / 60));
      return t('inspectorMisc.durationMinutes', { count: mins });
    })();
    return (
      <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
        <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.economic')}</Text>
        <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />
        {/* Estadísticas globales del catálogo — misma estructura que Collection inspector */}
        <Row label={t('inspectorMisc.statMin')} value={fmtMoney(marketStats.priceMin, statCurrency)} />
        <Row label={t('inspectorMisc.statMax')} value={fmtMoney(marketStats.priceMax, statCurrency)} />
        <Row label={t('inspectorMisc.statAverage')} value={fmtMoney(marketStats.priceAvg, statCurrency)} />
        <Row label={t('inspectorMisc.statMedian')} value={fmtMoney(marketStats.priceMedian, statCurrency)} />
        <Row label={t('inspectorMisc.statLastPaid')} value={fmtMoney(marketStats.lastTransactionPrice, lastCurrency)} valueColor={palette.pastelGold} />
        <Row label={t('inspectorMisc.statDate')} value={fmtDate(marketStats.lastTransactionAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
        <Row label={t('inspectorMisc.statSample')} value={sampleText} valueColor={withAlpha(palette.collectorTextMeta, 0.9)} />
        <Row label={t('inspectorMisc.totalCopiesReported')} value={fmtNum(marketStats.totalCopiesReported ?? marketStats.totalOwners)} />
        <Row label={t('inspectorMisc.copiesInMarket')} value={copiesInMarketText} />
        <Row label={t('inspectorMisc.wishlistCount')} value={wishlistText} />
        <Row label={t('inspectorMisc.listingsCreatedCount')} value={fmtNum(marketStats.listingsCreatedCount ?? marketStats.totalListings)} />
        <Row label={t('inspectorMisc.listingsRemovedCount')} value={fmtNum(marketStats.listingsRemovedCount)} />
        <Row label={t('inspectorMisc.closedListingsCount')} value={fmtNum(marketStats.closedListingsCount ?? marketStats.totalTransactionsCount)} />
        <Row label={t('inspectorMisc.avgListingDuration')} value={avgDurationText} />
        <Row label={t('inspectorMisc.firstListingAt')} value={fmtDate(marketStats.firstListingAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
        <Row label={t('inspectorMisc.lastListingAt')} value={fmtDate(marketStats.lastListingAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
        <Row label={t('inspectorMisc.firstDelistAt')} value={fmtDate(marketStats.firstDelistAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
        <Row label={t('inspectorMisc.lastDelistAt')} value={fmtDate(marketStats.lastDelistAt)} valueColor={withAlpha(palette.ivoryWhite, 0.85)} />
        <Row label={t('inspectorMisc.salePrice')} value={fmtMoney(marketStats.salePrice, statCurrency)} valueColor={palette.pastelGold} />
        <Row label={t('inspectorMisc.auctionMinimum')} value={fmtMoney(marketStats.auctionMinimum, statCurrency)} valueColor={palette.pastelGold} />
        <Row
          label={t('inspectorMisc.statRarity')}
          value={marketStats.rarityScore !== null ? (marketStats.rarityLabel ?? `${(marketStats.rarityScore * 100).toFixed(2)}%`) : EMPTY}
        />
      </View>
    );
  };

  const openEnumPopoverFromTarget = (
    target: any,
    key: 'acquisitionType' | 'condition' | 'currency' | 'isChase' | 'isPromo' | 'isError',
    options: readonly string[],
    current: string,
    onSelect: (value: string) => void,
    enumKind?: 'status' | 'acquisition' | 'condition',
  ) => {
    if (!target?.measureInWindow) return;
    target.measureInWindow((x: number, y: number, width: number, height: number) => {
      setEnumPopover({ key, options, current, onSelect, anchor: { x, y, width, height }, enumKind });
    });
  };

  if (!isRendered) return null;

  return (
    <Modal visible={isRendered} transparent onRequestClose={requestClose} animationType="none" hardwareAccelerated>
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
          {/* ── HEADER ── */}
          <Animated.View style={[styles.headerMedia, { height: headerMediaHeightAnim }]}>
            <TouchableOpacity
              style={styles.headerImagePressable}
              activeOpacity={0.9}
              onPress={() => {
                if (!displayImageUrl && morphSlides.length === 0) return;
                if (!imageExpanded) setImageExpanded(true);
              }}
            >
              {activeSlideUrl ? (
                <CachedImage source={{ uri: activeSlideUrl }} style={styles.headerImage} resizeMode="cover" />
              ) : (
                <View style={[styles.headerPlaceholder, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]}>
                  <TouchableOpacity
                    style={[styles.emptyAddButton, { borderColor: withAlpha(palette.pastelGold, 0.72), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.86) }]}
                    disabled={uploadingInventoryImage}
                    onPress={() => setImageSourceModalOpen(true)}
                  >
                    <Ionicons name="add" size={20} color={palette.pastelGold} />
                  </TouchableOpacity>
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
                hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
              >
                <Ionicons name="close" size={16} color={palette.ivoryWhite} />
              </TouchableOpacity>
            </View>

            {hasMultipleCopies && (
              <>
                {/* Large translucent chevrons overlaid on the image sides for
                    quick copy navigation. Kept low-opacity so they don't
                    fight the image visually. */}
                <Animated.View
                  style={[styles.copyEdgeNavLeft, { opacity: headerOverlayOpacityAnim }]}
                  pointerEvents={imageExpanded ? 'none' : 'auto'}
                >
                  <TouchableOpacity
                    onPress={() => cycleCopy('prev')}
                    disabled={isLoading}
                    style={[styles.copyEdgeButton, { backgroundColor: withAlpha(palette.obsidianBlack, 0.28) }]}
                    hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
                  >
                    <Ionicons name="chevron-back" size={32} color={withAlpha(palette.ivoryWhite, 0.82)} />
                  </TouchableOpacity>
                </Animated.View>
                <Animated.View
                  style={[styles.copyEdgeNavRight, { opacity: headerOverlayOpacityAnim }]}
                  pointerEvents={imageExpanded ? 'none' : 'auto'}
                >
                  <TouchableOpacity
                    onPress={() => cycleCopy('next')}
                    disabled={isLoading}
                    style={[styles.copyEdgeButton, { backgroundColor: withAlpha(palette.obsidianBlack, 0.28) }]}
                    hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
                  >
                    <Ionicons name="chevron-forward" size={32} color={withAlpha(palette.ivoryWhite, 0.82)} />
                  </TouchableOpacity>
                </Animated.View>
              </>
            )}

          </Animated.View>

          {/* ── BODY + MORPH STACK ── */}
          <View style={styles.afterHeader}>
            <Animated.View
              style={[styles.bodyLayer, { opacity: bodyOpacityAnim, transform: [{ translateY: bodyTranslateYAnim }] }]}
              pointerEvents={imageExpanded ? 'none' : 'auto'}
            >
              {/* ── Sticky actions (matches Collection inspector layout) ── */}
              <View style={styles.stickyActions}>
                {renderActionsRow()}
                {actionError ? (
                  <Text style={[styles.actionErrorText, { color: palette.destructive }]}>{actionError}</Text>
                ) : null}
              </View>

              {/* ── SCROLL BODY ── */}
              <ScrollView style={styles.consolePanel} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>

            {/* ── MI INVENTARIO ── */}
            {isOwned && !isWishlistMode && activeCopy && (
              <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'status')}</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>
                    {tEnum(t, 'status', effectiveStatus || 'Active')}
                  </Text>
                </View>

                {([
                  { key: 'acquisitionType', label: tField(t, 'acquisitionType'), options: ITEM_ACQUISITION_OPTIONS },
                  { key: 'condition', label: tField(t, 'condition'), options: ITEM_CONDITION_OPTIONS },
                ] as const).map((row) => {
                  const enumKind = row.key === 'acquisitionType' ? 'acquisition' : 'condition';
                  return (
                    <View key={row.key} style={styles.fieldRow}>
                      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                      <TouchableOpacity
                        style={[
                          styles.enumButton,
                          { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) },
                        ]}
                        onPress={(e) => {
                          const target = (e as any)?.currentTarget;
                          openEnumPopoverFromTarget(
                            target,
                            row.key,
                            row.options as readonly string[],
                            String(inventoryDrafts[row.key] || ''),
                            (value) => commitEnum(row.key, value),
                            enumKind,
                          );
                        }}
                      >
                        <Text style={[styles.fieldValue, { color: palette.ivoryWhite, flex: 0, textAlign: 'left', marginRight: 4 }]} numberOfLines={1}>
                          {inventoryDrafts[row.key] ? tEnum(t, enumKind, inventoryDrafts[row.key]) : '—'}
                        </Text>
                        <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {([
                  { key: 'nickname', label: tField(t, 'nickname') },
                  { key: 'location', label: tField(t, 'location') },
                  { key: 'storageReference', label: tField(t, 'storageReferenceShort') },
                  { key: 'notes', label: tField(t, 'notes'), multiline: true },
                  { key: 'specialCharacteristics', label: tField(t, 'specialCharacteristics'), multiline: true },
                ] as const).map((row) => (
                  <View key={row.key} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    {editingField === row.key ? (
                      <TextInput
                        style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                        value={editValue}
                        onChangeText={setEditValue}
                        onBlur={() => commitEdit(row.key)}
                        onSubmitEditing={() => commitEdit(row.key)}
                        autoFocus
                        keyboardType={(row as { keyboardType?: 'decimal-pad' | 'default' }).keyboardType ?? 'default'}
                        returnKeyType="done"
                        multiline={!!(row as { multiline?: boolean }).multiline}
                      />
                    ) : (
                      <TouchableOpacity style={styles.editTrigger} onPress={() => {
                        startEdit(row.key, inventoryDrafts[row.key]);
                      }}>
                        <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                          {formatFieldValue(row.key, inventoryDrafts[row.key])}
                        </Text>
                        {renderEditCue()}
                      </TouchableOpacity>
                    )}
                  </View>
                ))}

                {/* ── Pagado / Estimado / Moneda — parte del inventario personal ── */}
                {([
                  { key: 'pricePaid', label: tField(t, 'pricePaid'), keyboardType: 'decimal-pad' as const },
                  { key: 'currentEstimatedValue', label: tField(t, 'currentEstimatedValue'), keyboardType: 'decimal-pad' as const },
                ] as const).map((row) => (
                  <View key={row.key} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    {editingField === row.key ? (
                      <TextInput
                        style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                        value={editValue}
                        onChangeText={setEditValue}
                        onBlur={() => commitEdit(row.key)}
                        onSubmitEditing={() => commitEdit(row.key)}
                        autoFocus
                        keyboardType={row.keyboardType}
                        returnKeyType="done"
                      />
                    ) : (
                      <TouchableOpacity style={styles.editTrigger} onPress={() => startEdit(row.key, inventoryDrafts[row.key])}>
                        <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                          {formatFieldValue(row.key, inventoryDrafts[row.key])}
                        </Text>
                        {renderEditCue()}
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'currency')}</Text>
                  <TouchableOpacity
                    style={[
                      styles.enumButton,
                      { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) },
                    ]}
                    onPress={(e) => {
                      const target = (e as any)?.currentTarget;
                      openEnumPopoverFromTarget(target, 'currency', currencyOptions, currencyValue, (value) => commitEnum('currency', value));
                    }}
                  >
                    <Text style={[styles.fieldValue, { color: palette.ivoryWhite, flex: 0, textAlign: 'left', marginRight: 4 }]} numberOfLines={1}>{currencyValue || '—'}</Text>
                    <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ── INFORMACIÓN DEL ITEM + COLECCIÓN (General) ── */}
            <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
              <Text style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.general')}</Text>
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.24) }]} />

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'itemId')}</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>{itemIdValue || '—'}</Text>
              </View>

              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'slug')}</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>{itemSlugValue || '—'}</Text>
              </View>

              {/* rarity: read-only, computed by the ecosystem — shown with i18n enum translation */}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'rarity')}</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.75) }]} numberOfLines={1} ellipsizeMode="middle">
                  {templateDrafts.rarity ? tEnum(t, 'rarity', templateDrafts.rarity) : '—'}
                </Text>
              </View>

              {([
                { key: 'name', label: tField(t, 'name') },
                { key: 'number', label: tField(t, 'number') },
                { key: 'description', label: tField(t, 'description'), multiline: true },
                { key: 'subset', label: tField(t, 'subset') },
              ] as const).map((row) => (
                <View key={row.key} style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                  {templateEditingField === row.key ? (
                    <TextInput
                      style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                      value={templateEditValue}
                      onChangeText={setTemplateEditValue}
                      onEndEditing={() => { void commitTemplateSuggestion(row.key, templateEditValue); }}
                      autoFocus
                      returnKeyType="done"
                      multiline={!!(row as { multiline?: boolean }).multiline}
                    />
                  ) : (
                    <TouchableOpacity style={styles.editTrigger} onPress={() => startTemplateEdit(row.key, templateDrafts[row.key])}>
                      <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                        {formatFieldValue(row.key, templateDrafts[row.key])}
                      </Text>
                      {renderEditCue()}
                    </TouchableOpacity>
                  )}
                </View>
              ))}

              {([
                { key: 'isChase', label: tField(t, 'isChase') },
                { key: 'isPromo', label: tField(t, 'isPromo') },
                { key: 'isError', label: tField(t, 'isError') },
              ] as const).map((row) => (
                <View key={row.key} style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                  <TouchableOpacity
                    style={[
                      styles.enumButton,
                      { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.8) },
                    ]}
                    onPress={(e) => {
                      const target = (e as any)?.currentTarget;
                      openEnumPopoverFromTarget(
                        target,
                        row.key,
                        ['true', 'false'],
                        String(templateDrafts[row.key] || '').trim().toLowerCase(),
                        (value) => {
                          void commitTemplateSuggestion(row.key, value);
                        },
                      );
                    }}
                  >
                    <Text style={[styles.fieldValue, { color: palette.ivoryWhite, flex: 0, textAlign: 'left', marginRight: 4 }]} numberOfLines={1}>
                      {formatBooleanLabel(String(templateDrafts[row.key] || ''))}
                    </Text>
                    <Ionicons name="chevron-down" size={13} color={palette.pastelGold} />
                  </TouchableOpacity>
                </View>
              ))}

              {/* ── Sub-sección: contexto de Colección ── */}
              <View style={[styles.sectionDivider, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.18), marginTop: 8, marginBottom: 4 }]} />
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'name')}</Text>
                <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]}>{collectionName || '—'}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'collectionId')}</Text>
                <Text style={[styles.fieldValue, styles.compactFieldValue, { color: withAlpha(palette.ivoryWhite, 0.45) }]} numberOfLines={1}>
                  {collectionIdValue || '—'}
                </Text>
              </View>
              {activeCopy?.Item?.Collection?.PublisherName ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'publisher')}</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                    {activeCopy?.Item?.Collection?.PublisherName}
                  </Text>
                </View>
              ) : null}
              {(activeCopy?.Item?.Collection?.CollectionTagName || activeCopy?.Item?.Collection?.TagName || activeCopy?.Item?.Collection?.CollectionTag?.Name) ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'tag')}</Text>
                  <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                    {activeCopy?.Item?.Collection?.CollectionTagName || activeCopy?.Item?.Collection?.TagName || activeCopy?.Item?.Collection?.CollectionTag?.Name}
                  </Text>
                </View>
              ) : null}
              {(() => {
                const collectionType = String(
                  (activeCopy as any)?.collectionTypeName
                  || (activeCopy?.Item?.Collection as any)?.collectionTypeName
                  || (activeCopy?.Item?.Collection as any)?.collectionType?.name
                  || '',
                ).trim();
                if (!collectionType) return null;
                return (
                  <View style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{tField(t, 'type')}</Text>
                    <Text style={[styles.fieldValue, { color: palette.ivoryWhite }]} numberOfLines={1}>
                      {collectionType}
                    </Text>
                  </View>
                );
              })()}
            </View>

            {/* ── OTRAS VERSIONES (centro de control) ── */}
            {siblingVersions.length > 1 && (
              <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                <View style={styles.siblingStripWrap}>
                  {siblingVersionsLoading ? (
                    <View style={styles.siblingHeaderRow}>
                      <Text style={[styles.siblingHeaderLabel, { color: withAlpha(palette.textSecondary, 0.7) }]}>{t('inspectorMisc.loading')}</Text>
                    </View>
                  ) : null}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.siblingStripContent}
                  >
                    {siblingVersions.map((sv) => {
                      const isCurrent = sv.isCurrent;
                      const owned = sv.ownedCount > 0;
                      const inWishlist = sv.inWishlist;
                      const pending = siblingVersionPending === sv.id;
                      const chipBg = isCurrent
                        ? withAlpha(palette.pastelGold, 0.18)
                        : owned
                          ? withAlpha(palette.collectorAccent, 0.12)
                          : withAlpha(palette.collectorSurfaceSoft, 0.7);
                      const chipBorder = isCurrent
                        ? withAlpha(palette.pastelGold, 0.7)
                        : owned
                          ? withAlpha(palette.collectorAccent, 0.45)
                          : withAlpha(palette.collectorBorderSoft, 0.5);
                      const labelColor = isCurrent
                        ? palette.pastelGold
                        : owned
                          ? palette.ivoryWhite
                          : palette.textSecondary;
                      return (
                        <View
                          key={sv.id}
                          style={[styles.siblingChip, { backgroundColor: chipBg, borderColor: chipBorder }]}
                        >
                          <Text style={[styles.siblingChipLabel, { color: labelColor }]} numberOfLines={1}>
                            {sv.versionName}
                          </Text>
                          {owned ? (
                            <View style={[styles.siblingBadge, { backgroundColor: withAlpha(palette.collectorAccent, 0.85) }]}>
                              <Text style={[styles.siblingBadgeText, { color: palette.obsidianBlack }]}>
                                {sv.ownedCount > 1 ? `×${sv.ownedCount}` : '✓'}
                              </Text>
                            </View>
                          ) : isCurrent ? null : (
                            <TouchableOpacity
                              accessibilityLabel={inWishlist ? t('inspectorMisc.wishlistRemoveA11y') : t('inspectorMisc.wishlistAddA11y')}
                              disabled={pending}
                              onPress={() => { void toggleSiblingVersionWishlist(sv.id); }}
                              style={[styles.siblingHeartBtn, { opacity: pending ? 0.5 : 1 }]}
                            >
                              <Ionicons
                                name={inWishlist ? 'heart' : 'heart-outline'}
                                size={14}
                                color={inWishlist ? palette.pastelGold : withAlpha(palette.textSecondary, 0.85)}
                              />
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>
            )}

            {/* ── VERSIÓN ── */}
            {templateEntityVersionId && (
              <View style={[styles.bodyBlock, styles.bodyBlockTop, { borderTopColor: withAlpha(palette.collectorBorderSoft, 0.22) }]}>
                {([
                  { key: 'versionName', label: tField(t, 'versionName') },
                  { key: 'versionCode', label: tField(t, 'versionCode') },
                  { key: 'colorVariant', label: tField(t, 'colorVariant') },
                  { key: 'finish', label: tField(t, 'finish') },
                  { key: 'gradingService', label: tField(t, 'gradingService') },
                  { key: 'gradeValue', label: tField(t, 'gradeValue') },
                  { key: 'estimatedValue', label: tField(t, 'estimatedValue'), keyboardType: 'decimal-pad' as const },
                  { key: 'autographDetails', label: tField(t, 'autographDetails'), multiline: true },
                  { key: 'serialNumberRange', label: tField(t, 'serialNumberRange') },
                ] as const).map((row) => (
                  <View key={row.key} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{row.label}</Text>
                    {templateEditingField === row.key ? (
                      <TextInput
                        style={[styles.editInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.pastelGold, 0.45) }]}
                        value={templateEditValue}
                        onChangeText={setTemplateEditValue}
                        onEndEditing={() => { void commitTemplateSuggestion(row.key, templateEditValue); }}
                        autoFocus
                        keyboardType={(row as { keyboardType?: 'decimal-pad' | 'default' }).keyboardType ?? 'default'}
                        returnKeyType="done"
                        multiline={!!(row as { multiline?: boolean }).multiline}
                      />
                    ) : (
                      <TouchableOpacity style={styles.editTrigger} onPress={() => startTemplateEdit(row.key, templateDrafts[row.key])}>
                        <Text style={[styles.fieldValue, styles.compactFieldValue, { color: palette.ivoryWhite }]} numberOfLines={1} ellipsizeMode="middle">
                          {formatFieldValue(row.key, templateDrafts[row.key])}
                        </Text>
                        {renderEditCue()}
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}

            {renderEconomicBody()}

            {/* ── Universal inspector action stack (rendered at the BOTTOM) ── */}
            <InspectorActionsRow
              enabled={isOwned ? ['wiki', 'transfer', 'report', 'delete'] : ['wiki', 'report']}
              busyAction={inspectorActions.busyAction}
              labelKeyOverrides={{
                delete: 'inspectorActions.deleteItem',
              }}
              onWiki={(() => {
                const id = String(item?.id || activeCopy?.ItemId || '');
                if (!id) return undefined;
                return () => {
                  wiki.openEntity({ type: 'item', id });
                  router.push('/(tabs)/Wiki' as any);
                };
              })()}
              onReport={(() => {
                const id = String(item?.id || activeCopy?.ItemId || '');
                if (!id) return undefined;
                return async (reason) => {
                  await inspectorActions.submitReport({ entityType: 'ITEM', entityId: id }, reason);
                };
              })()}
              onTransfer={
                isOwned && activeCopy?.Id
                  ? () => setTransferSheetOpen(true)
                  : undefined
              }
              onDelete={
                isOwned && activeCopy?.Id
                  ? async () => {
                      const ok = await inspectorActions.deleteUserItem(String(activeCopy.Id));
                      if (ok) {
                        emitInventoryRefresh('items');
                        onCopyDeleted?.(String(activeCopy.Id));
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
                canManageInventory={isOwned}
                progress={morphProgress}
                onSuggestCover={(url) => suggestUrlAsCover(url)}
                onPickAndSuggestCover={(source) => pickAndUploadSuggestedImage(source)}
                onAddImage={(source) => pickAndUploadInventoryImage(source)}
                onRemoveImage={(url) => removeInventoryImage(url)}
                onReportImage={async (_url, reason) => {
                  const id = String(item?.id || activeCopy?.ItemId || '');
                  if (!id) return;
                  await inspectorActions.submitReport({ entityType: 'ITEM', entityId: id }, reason);
                }}
                uploadingSuggested={uploadingSuggestedImage}
                uploadingInventory={uploadingInventoryImage}
                reportingImage={inspectorActions.busyAction === 'report'}
                errorText={actionError}
              />
            </Animated.View>
          </View>

          {/* ── Floating titles (always visible; slide between image-bottom and below-image) ── */}
          <Animated.View
            style={[styles.titlesFloating, { top: titlesTopAnim }]}
            pointerEvents="none"
          >
            {hasMultipleCopies || nickname ? (
              <Text style={[styles.headerBannerPrimary, { color: withAlpha(palette.ivoryWhite, imageExpanded ? 0.95 : 0.8), fontFamily: Fonts.sans }]} numberOfLines={1}>
                {hasMultipleCopies ? `(${copyIndex + 1}/${copies.length}) ` : ''}{nickname}
              </Text>
            ) : null}
            <View style={[styles.headerRule, { backgroundColor: withAlpha(palette.pastelGold, 0.52) }]} />
            <Text style={[styles.headerBannerSecondary, { color: withAlpha(palette.ivoryWhite, imageExpanded ? 0.82 : 0.62), fontFamily: Fonts.sans }]} numberOfLines={1}>
              {name}
            </Text>
          </Animated.View>

          {/* ── HYDRATION / SYNCING OVERLAY ── */}
          <LocalLoadingOverlay
            visible={shouldBlockInspectorContent || isSyncing}
            style={styles.hydrationOverlay}
            blockTouches
          />
        </Animated.View>

        {/* ── DELETE CONFIRM ── */}
        <Modal
          visible={deleteConfirmVisible}
          transparent
          animationType="fade"
          onRequestClose={() => { if (!isDeleting) setDeleteConfirmVisible(false); }}
        >
          <View style={styles.confirmOverlay}>
            <TouchableOpacity
              style={[styles.confirmBackdrop, { backgroundColor: withAlpha(palette.background, 0.74) }]}
              activeOpacity={1}
              disabled={isDeleting}
              onPress={() => { if (!isDeleting) setDeleteConfirmVisible(false); }}
            />
            <View style={[styles.confirmCard, { backgroundColor: palette.collectorSurface, borderColor: withAlpha(palette.collectorBorderSoft, 0.7) }]}>
              <Text style={[styles.confirmTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{t('inspectorMisc.deleteCopyTitle')}</Text>
              <Text style={[styles.confirmMessage, { color: palette.collectorTextMeta }]}>{t('inspectorMisc.deleteCopyMessage')}</Text>
              <View style={styles.confirmActions}>
                <TouchableOpacity
                  style={[styles.confirmSecondaryButton, { borderColor: withAlpha(palette.collectorBorderSoft, 0.6), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.7) }]}
                  disabled={isDeleting}
                  onPress={() => setDeleteConfirmVisible(false)}
                >
                  <Text style={[styles.confirmSecondaryText, { color: palette.ivoryWhite }]}>{t('inspectorMisc.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmPrimaryButton, { borderColor: withAlpha(palette.destructive, 0.7), backgroundColor: withAlpha(palette.destructive, 0.24), opacity: isDeleting ? 0.6 : 1 }]}
                  disabled={isDeleting}
                  onPress={() => { void deleteItem(); }}
                >
                  <Text style={[styles.confirmPrimaryText, { color: palette.destructiveForeground }]}>{isDeleting ? t('inspectorMisc.deletingCopy') : t('inspectorMisc.deleteCopy')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal
          visible={!!enumPopover}
          transparent
          animationType="fade"
          onRequestClose={() => setEnumPopover(null)}
        >
          {(() => {
            if (!enumPopover) return null;
            const { x, y, width: aw, height: ah } = enumPopover.anchor;
            const POPOVER_WIDTH = Math.max(aw, 160);
            const POPOVER_MAX_HEIGHT = 260;
            const MARGIN = 8;
            const screenWin = Dimensions.get('window');
            const spaceBelow = screenWin.height - (y + ah) - MARGIN;
            const spaceAbove = y - MARGIN;
            const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
            const popoverHeight = Math.min(
              POPOVER_MAX_HEIGHT,
              openUp ? spaceAbove : spaceBelow,
              enumPopover.options.length * 38 + 12,
            );
            const top = openUp ? Math.max(MARGIN, y - popoverHeight - 4) : y + ah + 4;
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
                      const isBooleanOption = enumPopover.key === 'isChase' || enumPopover.key === 'isPromo' || enumPopover.key === 'isError';
                      return (
                        <TouchableOpacity
                          key={option}
                          style={[styles.enumVerticalItem, selected ? { backgroundColor: withAlpha(palette.pastelGold, 0.18) } : null]}
                          onPress={() => {
                            enumPopover.onSelect(option);
                            setEnumPopover(null);
                          }}
                        >
                          <Text style={[styles.enumVerticalItemText, { color: selected ? palette.pastelGold : palette.ivoryWhite }]} numberOfLines={1}>
                            {enumPopover.enumKind
                              ? tEnum(t, enumPopover.enumKind, option)
                              : isBooleanOption
                                ? formatBooleanLabel(option)
                                : option}
                          </Text>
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
        collectionId={String(item?.collectionId || '')}
        excludeUserCollectionId={activeCopy?.UserCollectionId ?? null}
        onSelectCollection={async (targetUserCollectionId) => {
          if (!activeCopy?.Id) return;
          const ok = await inspectorActions.moveUserItem(String(activeCopy.Id), targetUserCollectionId);
          if (ok) emitInventoryRefresh('items');
          else if (inspectorActions.actionError) {
            throw new Error(inspectorActions.actionError);
          }
        }}
        onSelectRecipient={async (recipientActorId) => {
          if (!activeCopy?.Id) return;
          const ok = await inspectorActions.giftUserItem(String(activeCopy.Id), recipientActorId);
          if (ok) emitInventoryRefresh('items');
          else if (inspectorActions.actionError) {
            throw new Error(inspectorActions.actionError);
          }
        }}
        assetType="USER_ITEM"
        assetRecordId={String(activeCopy?.Id || '')}
        onConsumed={() => emitInventoryRefresh('items')}
      />

      <ImageSourceModal
        visible={imageSourceModalOpen}
        onClose={() => setImageSourceModalOpen(false)}
        onPick={(source: ImageSource) => {
          void pickAndUploadInventoryImage(source);
        }}
      />
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject },
  cardShell: {
    width: '100%',
    height: '100%',
    maxHeight: '100%',
    borderRadius: 0,
    borderWidth: 0,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  headerMedia: { height: 272, width: '100%' },
  headerImagePressable: { width: '100%', height: '100%' },
  headerImage: { width: '100%', height: '100%' },
  headerPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  emptyAddButton: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerGradientTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerGradientBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 172 },
  topSafeRail: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14, alignItems: 'flex-end' },
  headerTitles: { position: 'absolute', left: 18, right: 58, bottom: 14, gap: 4 },
  headerBannerPrimary: { fontSize: 10, letterSpacing: 2.6, textTransform: 'uppercase' },
  headerBannerSecondary: { fontSize: 13, letterSpacing: 0.35, textTransform: 'uppercase' },
  headerMetaLine: { fontSize: 11, letterSpacing: 0.35 },
  headerRule: { width: 84, height: 1.5, borderRadius: 99 },
  copyNav: { position: 'absolute', right: 14, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14 },
  copyButton: { paddingHorizontal: 3, paddingVertical: 2 },
  copyLabel: { fontSize: 11, fontWeight: '600' },
  copyEdgeNavLeft: { position: 'absolute', left: 0, top: 72, bottom: 80, width: 64, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 6 },
  copyEdgeNavRight: { position: 'absolute', right: 0, top: 72, bottom: 80, width: 64, justifyContent: 'center', alignItems: 'flex-end', paddingRight: 6 },
  copyEdgeButton: { width: 44, height: 64, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  closeBtn: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  closeBtnElevated: { position: 'relative', top: 0, right: 0, width: 38, height: 38, borderRadius: 19 },
  stickyActions: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  headerInlineMenu: { gap: 8, paddingHorizontal: 16 },
  headerMenuOption: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  headerMenuOptionText: { fontSize: 13, fontWeight: '600' },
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
  // Sibling-versions chip strip ("centro de control")
  siblingStripWrap: { gap: 6 },
  siblingHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  siblingHeaderLabel: { fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  siblingStripContent: { gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  siblingChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, maxWidth: 180 },
  siblingChipLabel: { fontSize: 12, fontWeight: '600', maxWidth: 120 },
  siblingBadge: { minWidth: 20, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  siblingBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  siblingHeartBtn: { paddingVertical: 2, paddingHorizontal: 2 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionButton: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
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
  gateHint: { fontSize: 11, lineHeight: 16, fontStyle: 'italic' },
  checklistBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  checklistTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checklistItem: { fontSize: 12, fontWeight: '500' },
  galleryWrap: { gap: 8 },
  galleryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  galleryAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  galleryAddText: { fontSize: 11, fontWeight: '700' },
  galleryEmpty: { fontSize: 11, fontStyle: 'italic', lineHeight: 16 },
  galleryList: { gap: 8, paddingVertical: 4 },
  galleryThumb: { width: 64, height: 64, borderRadius: 10, overflow: 'hidden', position: 'relative' },
  galleryThumbImage: { width: '100%', height: '100%' },
  galleryPrimaryBadge: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 2 },
  galleryPrimaryText: { fontSize: 8, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 },
  statChip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minWidth: 76, alignItems: 'center' },
  statLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 2 },
  statValue: { fontSize: 14, fontWeight: '700' },
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 26, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 9.5, letterSpacing: 1.1, textTransform: 'uppercase', flex: 0.9, paddingTop: 2 },
  fieldValue: { fontSize: 12, fontWeight: '600', flex: 1.1, textAlign: 'right' },
  compactFieldValue: { fontFamily: 'monospace', letterSpacing: 0.1 },
  enumButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  disabledInput: { opacity: 0.46 },
  enumInlineWrap: { flex: 1.2 },
  enumInlineList: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'flex-end', paddingLeft: 4 },
  enumChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  enumChipText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
  popoverPanel: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  enumVerticalItem: {
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  enumVerticalItemText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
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
  deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 11, marginTop: 8 },
  deleteButtonText: { fontSize: 13, fontWeight: '700' },
  confirmOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  confirmBackdrop: { ...StyleSheet.absoluteFillObject },
  confirmCard: { width: '82%', borderWidth: 1, borderRadius: 18, padding: 22, gap: 14 },
  confirmTitle: { fontSize: 17, fontWeight: '700' },
  confirmMessage: { fontSize: 13, lineHeight: 20 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  confirmSecondaryButton: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  confirmSecondaryText: { fontSize: 13, fontWeight: '600' },
  confirmPrimaryButton: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  confirmPrimaryText: { fontSize: 13, fontWeight: '700' },
  hydrationOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 30, backgroundColor: 'rgba(0,0,0,0.35)' },
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerBackdrop: { ...StyleSheet.absoluteFillObject },
  viewerCard: { width: '86%', maxHeight: '84%', borderWidth: 1, borderRadius: 18, overflow: 'hidden', padding: 12, gap: 10, alignItems: 'center' },
  viewerImage: { width: '100%', height: 320, borderRadius: 10 },
  viewerPlaceholder: { width: '100%', height: 320, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewerPlaceholderText: { fontSize: 14 },
  viewerSuggestButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
  viewerSuggestButtonText: { fontSize: 12, fontWeight: '600' },
  viewerPlusButton: { position: 'absolute', bottom: 52, right: 18, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  viewerInlineMenu: { position: 'absolute', bottom: 100, right: 16, borderWidth: 1, borderRadius: 12, overflow: 'hidden', minWidth: 140 },
  viewerMenuOption: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  viewerMenuOptionText: { fontSize: 13, fontWeight: '600' },
});
