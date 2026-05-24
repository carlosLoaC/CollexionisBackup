import { Ionicons } from '@expo/vector-icons';
import { Fonts, withAlpha } from '@/constants/globals';
import { CollectionCard } from '@/components/features/Collection.card';
import { CachedImage } from '@/components/ui/CachedImage';
import { MiVitrinaCollectionList } from '@/components/features/MiVitrinaCollection.list';
import { CollectionShowcaseCard } from '@/components/features/CollectionShowcase.card';
import { ItemCard } from '@/components/features/Item.card';
import { MiVitrinaItemList } from '@/components/features/MiVitrinaItem.list';
import { ItemShowcaseCard } from '@/components/features/ItemShowcase.card';
import { ListBrushMarker, buildListMarkerMetrics, getDefaultBrushColors } from '@/components/features/ListBrushMarker';
import { CollectionInspector } from '@/components/inspectors/Collection.inspector';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import type { TemplateItem } from '@/common/hooks/useItemInspector';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useLibraryViewMode } from '@/contexts/LibraryViewModeContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { useI18n } from '@/contexts/I18nContext';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { formatItemNumber } from '@/utils/format-item-number';
import { socialApi, tradingApi, type HomeFeedCard, type MarketplaceItem } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import type { DisplayCollection, DisplayItem } from '@collexionis/lib/models';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useFocusEffect } from 'expo-router';
import { subscribeInventoryRefresh, shouldRefreshForTopic } from '@/utils/inventory-refresh-events';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    FlatList,
    type GestureResponderEvent,
    Image,
    Linking,
    Modal,
    PanResponder,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions
} from 'react-native';
import { PinchGestureHandler } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

type InspectorOrigin = { x: number; y: number } | null;
const ALLOWED_MARKET_STATUSES: Array<MarketplaceItem['status']> = ['ForSale', 'ForTrade', 'ForAuction'];
const SHOWCASE_CARD_RATIO = 3 / 5.5;
const CARD_SIZE_STEP = 10;

type ActionOption = {
  userItemId: string;
  name: string;
  nickname?: string;
  rarity?: string;
  imageUrl?: string;
  collectionName?: string;
  collectionTagName?: string;
  itemNumber?: string;
  condition?: string;
  inventoryValue?: number;
  currency?: string;
};

type SponsoredHomeCard = Extract<HomeFeedCard, { type: 'SPONSORED_AD' }>;

type ShowcaseDeckCard =
  | { kind: 'market'; id: string; item: MarketplaceItem }
  | { kind: 'sponsored'; id: string; ad: SponsoredHomeCard };

export default function PublicShowcaseScreen() {
  const palette = useThemePalette();
  const { user, loading: authLoading, actorId, authUserId } = useAuth();
  const { t, locale } = useI18n();
  const { width, height } = useWindowDimensions();
  const { contentTopInset, menuHeight, screenHeight } = useTabLayer();
  const globalTopInset = getGlobalTabPreContentInset(contentTopInset, screenHeight);

  const profileAuthUserId = useMemo(() => authUserId || user?.id || null, [authUserId, user?.id]);
  const tradingUserId = actorId || profileAuthUserId;

  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [myItems, setMyItems] = useState<MarketplaceItem[]>([]);
  const [sponsoredCards, setSponsoredCards] = useState<SponsoredHomeCard[]>([]);
  const [adInsertionHints, setAdInsertionHints] = useState<number[]>([]);
  const showcaseSessionDepthRef = useRef(0);
  const lastFetchedAtRef = useRef<number>(0);
  const [showcaseMode, setShowcaseMode] = useState<'public' | 'mine'>('public');
  const [loading, setLoading] = useState(true);
  const [deckIndex, setDeckIndex] = useState(0);
  const [auraReady, setAuraReady] = useState(true);
  const [collectionInspector, setCollectionInspector] = useState<DisplayCollection | null>(null);
  const [itemInspector, setItemInspector] = useState<TemplateItem | null>(null);
  const [inspectorCopies, setInspectorCopies] = useState<DisplayItem[]>([]);
  const [inspectorCopyId, setInspectorCopyId] = useState<string | null>(null);
  const [inspectorOrigin, setInspectorOrigin] = useState<InspectorOrigin>(null);
  const [stageDimensions, setStageDimensions] = useState({ width: 0, height: 0 });
  const [submittingOfferId, setSubmittingOfferId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionEntry, setActionEntry] = useState<MarketplaceItem | null>(null);
  const [actionOptions, setActionOptions] = useState<ActionOption[]>([]);
  const [committedOfferedItemIds, setCommittedOfferedItemIds] = useState<Set<string>>(new Set());
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [offerAmount, setOfferAmount] = useState('');
  const { preferredCurrency, convertAmount, refreshCurrencyContext } = useCurrencyRates(profileAuthUserId);
  const headerOwnerId = 'Tab:PublicShowcase';

  // ── Library-style view mode (pinch to switch card ↔ list) for Mi Vitrina ──
  const { viewMode, setViewMode } = useLibraryViewMode();
  const { onPinchStateChange } = usePinchViewMode({
    currentMode: viewMode,
    setMode: (mode) => setViewMode(mode === 'checklist' ? 'list' : mode),
    allowedModes: ['card', 'list'],
  });

  const swipe = useRef(new Animated.Value(0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;
  const cardOpacity = useRef(new Animated.Value(1)).current;
  const absorbScale = useRef(new Animated.Value(1)).current;

  const isTransitioning = useRef(false);

  const removeItemWithAbsorbTransition = useCallback(async (itemId: string) => {
    if (!itemId) return;
    if (isTransitioning.current) {
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      return;
    }

    isTransitioning.current = true;
    setAuraReady(false);

    swipe.stopAnimation();
    pressScale.stopAnimation();
    cardOpacity.stopAnimation();
    absorbScale.stopAnimation();

    await new Promise<void>((resolve) => {
      Animated.parallel([
        Animated.timing(cardOpacity, {
          toValue: 0,
          duration: 260,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(absorbScale, {
          toValue: 0.72,
          duration: 300,
          easing: Easing.in(Easing.bezier(0.22, 0.6, 0.22, 1)),
          useNativeDriver: true,
        }),
        Animated.timing(swipe, {
          toValue: 0,
          duration: 240,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => resolve());
    });

    let hasNextCard = false;
    setItems((prev) => {
      const removedIndex = prev.findIndex((item) => item.id === itemId);
      const next = prev.filter((item) => item.id !== itemId);
      hasNextCard = next.length > 0;
      setDeckIndex((current) => {
        if (next.length === 0) return 0;
        if (removedIndex < 0) return Math.min(current, next.length - 1);
        return removedIndex >= next.length ? 0 : removedIndex;
      });
      return next;
    });

    if (hasNextCard) {
      swipe.setValue(22);
      pressScale.setValue(0.99);
      cardOpacity.setValue(0);
      absorbScale.setValue(0.9);

      await new Promise<void>((resolve) => {
        Animated.parallel([
          Animated.timing(swipe, {
            toValue: 0,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(cardOpacity, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(absorbScale, {
            toValue: 1,
            duration: 240,
            easing: Easing.out(Easing.bezier(0.2, 0.9, 0.2, 1)),
            useNativeDriver: true,
          }),
          Animated.timing(pressScale, {
            toValue: 1,
            duration: 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => resolve());
      });
    } else {
      swipe.setValue(0);
      pressScale.setValue(1);
      cardOpacity.setValue(1);
      absorbScale.setValue(1);
    }

    setAuraReady(true);
    isTransitioning.current = false;
  }, [absorbScale, cardOpacity, pressScale, swipe]);

  /* ---------------- FETCH ---------------- */

  const fetchMarketplace = useCallback(async () => {
    if (authLoading) return;
    if (!tradingUserId) {
      setItems([]);
      setMyItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      setError(null);
      const [response, myResponse, composedFeed] = await Promise.all([
        localFirst<any>({
          key: `@trading/marketplace:public:100`,
          fetcher: () => tradingApi.getMarketplace({ scope: 'public', limit: 100, offset: 0 }),
          staleMs: 5 * 60_000,
        }),
        tradingApi
          .getMarketplace({
            scope: 'mine',
            limit: 100,
            offset: 0,
          })
          .catch(() => ({ items: [], total: 0 })),
        socialApi
          .getComposedHomeFeed({
            page: 1,
            limit: 24,
            placement: 'WEB_PUBLIC_SHOWCASE',
            language: locale,
            sessionDepth: showcaseSessionDepthRef.current,
            interactionScore: 0.66,
            fatigueScore: 0.27,
            noveltyPreference: 0.74,
          })
          .catch(() => null),
      ]);

      const responseItems = Array.isArray(response?.items) ? response.items : [];
      const visibleItems = responseItems.filter((entry: any) => ALLOWED_MARKET_STATUSES.includes(entry.status));
      const rankByMatch = (entry: MarketplaceItem) => {
        if (entry.matchTier === 'FM' || entry.perfectMatch) return 0;
        if (entry.matchTier === 'M' || entry.mutualMatch || entry.needsItem) return 1;
        return 2;
      };
      const sortedItems = [...visibleItems].sort((left, right) => {
        const byMatch = rankByMatch(left) - rankByMatch(right);
        if (byMatch !== 0) return byMatch;
        const leftCreated = String(left.updatedAt || left.createdAt || '');
        const rightCreated = String(right.updatedAt || right.createdAt || '');
        if (leftCreated !== rightCreated) return leftCreated < rightCreated ? 1 : -1;
        return String(left.id).localeCompare(String(right.id));
      });
      setItems(sortedItems);

      const myResponseItems = Array.isArray(myResponse?.items) ? myResponse.items : [];
      const myVisibleItems = myResponseItems.filter((entry) => ALLOWED_MARKET_STATUSES.includes(entry.status));
      const sortedMyItems = [...myVisibleItems].sort((left, right) => {
        const leftCreated = String(left.updatedAt || left.createdAt || '');
        const rightCreated = String(right.updatedAt || right.createdAt || '');
        if (leftCreated !== rightCreated) return leftCreated < rightCreated ? 1 : -1;
        return String(left.id).localeCompare(String(right.id));
      });
      setMyItems(sortedMyItems);

      const sponsored = (composedFeed?.data || []).filter(
        (card): card is SponsoredHomeCard => card.type === 'SPONSORED_AD',
      );
      setSponsoredCards(sponsored);
      setAdInsertionHints((composedFeed?.meta?.adInsertions || []).map((insertion) => insertion.position));
      showcaseSessionDepthRef.current += composedFeed?.data?.length || 0;
      lastFetchedAtRef.current = Date.now();
    } catch (err) {
      const message = err instanceof Error ? err.message : t('publicShowcase.errorLoad');
      setError(message);
      setItems([]);
      setMyItems([]);
      setSponsoredCards([]);
      setAdInsertionHints([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, locale, t, tradingUserId]);

  const loadCommittedOfferedItemIds = useCallback(async () => {
    if (!tradingUserId) {
      setCommittedOfferedItemIds(new Set());
      return;
    }

    try {
      const offers = await localFirst<any[]>({
        key: `@trading/myOffersWide:${tradingUserId}`,
        fetcher: () => tradingApi.getMyOffersModel(undefined, 1, 500),
        staleMs: 5 * 60_000,
      }).catch(() => []);

      const committed = new Set<string>();
      for (const offer of offers) {
        const status = String(offer?.status || '').toUpperCase();
        if (status !== 'PENDING' && status !== 'ACCEPTED') {
          continue;
        }
        const offeredIds = Array.isArray(offer?.offeredUserItemIds) ? offer.offeredUserItemIds : [];
        for (const offeredId of offeredIds) {
          if (offeredId) committed.add(String(offeredId));
        }
      }

      setCommittedOfferedItemIds(committed);
    } catch {
      setCommittedOfferedItemIds(new Set());
    }
  }, [tradingUserId]);

  useFocusEffect(
    useCallback(() => {
      // Stale window: avoid hammering Render free tier on every focus. Only
      // re-fetch if the cache is older than 60s or has never been loaded.
      const FRESH_WINDOW_MS = 60_000;
      const isStale = Date.now() - lastFetchedAtRef.current > FRESH_WINDOW_MS;
      if (isStale) {
        void fetchMarketplace();
        void loadCommittedOfferedItemIds();
      }
      void refreshCurrencyContext();
    }, [fetchMarketplace, loadCommittedOfferedItemIds, refreshCurrencyContext]),
  );

  // Live refresh: when the inspector changes an item's market status
  // (e.g. ForSale → Active to retire it from Mi Vitrina), the inspector
  // emits an inventory-refresh event. Without this subscription the card
  // stays visible until the user navigates away and back. We re-fetch the
  // marketplace whenever an 'items' or 'all' event fires so Mi Vitrina /
  // Vitrina pública stay coherent with the user's latest changes.
  useEffect(() => {
    return subscribeInventoryRefresh((topic) => {
      if (!shouldRefreshForTopic(topic, ['items'])) return;
      lastFetchedAtRef.current = 0;
      void fetchMarketplace();
      void loadCommittedOfferedItemIds();
    });
  }, [fetchMarketplace, loadCommittedOfferedItemIds]);

  const publicMarketItems = useMemo(() => items, [items]);
  const privateMarketItems = useMemo(() => myItems, [myItems]);

  const publicDeckItems = useMemo<ShowcaseDeckCard[]>(() => {
    const marketCards: ShowcaseDeckCard[] = publicMarketItems.map((item) => ({
      kind: 'market',
      id: `market-${item.id}`,
      item,
    }));

    if (!sponsoredCards.length || !marketCards.length) {
      return marketCards;
    }

    const mixedCards = [...marketCards];
    sponsoredCards.forEach((ad, index) => {
      const hintPosition = adInsertionHints[index] ?? 4 + (index * 7);
      const clampedPosition = Math.max(1, Math.min(mixedCards.length, hintPosition));
      mixedCards.splice(clampedPosition, 0, {
        kind: 'sponsored',
        id: `sponsored-${ad.payload.campaignId}-${index}`,
        ad,
      });
    });

    return mixedCards;
  }, [adInsertionHints, publicMarketItems, sponsoredCards]);

  const privateDeckItems = useMemo<ShowcaseDeckCard[]>(
    () => privateMarketItems.map((item) => ({
      kind: 'market',
      id: `market-${item.id}`,
      item,
    })),
    [privateMarketItems],
  );

  const deckItems = useMemo<ShowcaseDeckCard[]>(
    () => (showcaseMode === 'public' ? publicDeckItems : privateDeckItems),
    [privateDeckItems, publicDeckItems, showcaseMode],
  );

  // ────────────────────────────────────────────────────────────────────────
  // Image prefetch — eliminates the "card paints, then image pops in later"
  // flicker that the user reported. Following the global hydration-first
  // rule: every input the surface needs (including bitmaps) must be warmed
  // before the surface mounts the new identity.
  //
  // Strategy: on every deck change, prefetch the current image plus an
  // expanding window of neighbors so a swipe in either direction never
  // hits an empty image frame.
  // ────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const length = deckItems.length;
    if (!length) return;
    const NEIGHBOR_WINDOW = 2;
    const seen = new Set<string>();
    for (let offset = -NEIGHBOR_WINDOW; offset <= NEIGHBOR_WINDOW; offset += 1) {
      const idx = ((deckIndex + offset) % length + length) % length;
      const entry = deckItems[idx];
      const url =
        entry?.kind === 'market'
          ? entry.item.imageUrl
          : entry?.kind === 'sponsored'
          ? entry.ad.payload?.imageUrl
          : undefined;
      if (url && !seen.has(url)) {
        seen.add(url);
        Image.prefetch(url).catch(() => null);
      }
    }
  }, [deckItems, deckIndex]);

  useEffect(() => {
    setSelectedOptionIds((prev) => prev.filter((id) => !committedOfferedItemIds.has(id)));
  }, [committedOfferedItemIds]);

  useEffect(() => {
    if (isTransitioning.current) return;
    setDeckIndex(0);
    swipe.setValue(0);
    setAuraReady(false);
    const raf = requestAnimationFrame(() => setAuraReady(true));
    return () => cancelAnimationFrame(raf);
  }, [deckItems.length, swipe]);

  /* ---------------- DIMENSIONES RESPONSIVAS ---------------- */

  const effectiveScreenWidth = Math.max(1, width);
  const isTabletLike = effectiveScreenWidth >= 700;
  const availableViewportHeight = Math.max(1, height - contentTopInset - menuHeight);
  const measuredStageHeight = stageDimensions.height > 0 ? stageDimensions.height : availableViewportHeight;

  // Base sizing by width, then cap by height to prevent overflow on wide tablets.
  const widthBasedCardWidth = Math.round(effectiveScreenWidth * (isTabletLike ? 0.74 : 0.86));
  const widthBasedCardHeight = Math.round(widthBasedCardWidth / SHOWCASE_CARD_RATIO);

  // Reserve vertical breathing room for top/bottom translucent UI layers.
  const stageUsableRatio = isTabletLike ? 0.74 : 0.9;
  const maxCardHeightByStage = Math.max(
    360,
    Math.floor((measuredStageHeight * stageUsableRatio) / CARD_SIZE_STEP) * CARD_SIZE_STEP,
  );

  const cardHeight = Math.min(widthBasedCardHeight, maxCardHeightByStage);
  const cardWidth =
    widthBasedCardHeight > maxCardHeightByStage
      ? Math.round(cardHeight * SHOWCASE_CARD_RATIO)
      : widthBasedCardWidth;

  const horizontalFree = Math.max(12, Math.round((effectiveScreenWidth - cardWidth) / 2));

  /* ---------------- RESOLVERS DE AURA Y PULSE ---------------- */

  const resolveHighlight = (item: MarketplaceItem): 'none' | 'gold' | 'orange' => {
    if (item.matchTier === 'FM') return 'gold';
    if (item.matchTier === 'M') return 'orange';
    if (item.matchTier === 'NA') return 'none';

    if (item.highlight === 'gold' || item.highlight === 'orange') {
      return item.highlight;
    }
    if (item.perfectMatch) return 'gold';
    if (item.mutualMatch || item.needsItem) return 'orange';
    return 'none';
  };

  const resolvePulse = (item: MarketplaceItem): boolean => {
    if (item.matchTier === 'FM') return true;
    if (item.matchTier === 'M' || item.matchTier === 'NA') return false;

    if (!item.pulse) return false;
    if (item.status !== 'ForTrade') return true;
    const optionsCount = Array.isArray(item.exchangeOptions) ? item.exchangeOptions.length : 0;
    return optionsCount > 0;
  };

  const getActionLabel = (status: MarketplaceItem['status']) => {
    if (status === 'ForSale') return t('publicShowcase.actions.buy');
    if (status === 'ForTrade') return t('publicShowcase.actions.trade');
    return t('publicShowcase.actions.offer');
  };

  const buildOfferTarget = (entry: MarketplaceItem) => {
    if (entry.type === 'collection') {
      return { userCollectionId: entry.id };
    }
    if (entry.type === 'itemVersion') {
      return { userItemVersionId: entry.id };
    }
    return { userItemId: entry.id };
  };

  const mapExchangeOptions = useCallback((entry: MarketplaceItem): ActionOption[] => {
    if (!Array.isArray(entry.exchangeOptions)) return [];
    return entry.exchangeOptions
      .filter((opt) => opt?.userItemId && !committedOfferedItemIds.has(String(opt.userItemId)))
      .map((opt) => ({
        userItemId: opt.userItemId,
        name: opt.name,
        nickname: (opt as { nickname?: string }).nickname,
        rarity: opt.rarity,
        imageUrl: opt.imageUrl,
        collectionName: opt.collectionName,
        collectionTagName: (opt as { collectionTagName?: string }).collectionTagName,
        itemNumber: opt.itemNumber,
        condition: opt.condition,
        inventoryValue: opt.inventoryValue,
        currency: opt.currency,
      }));
  }, [committedOfferedItemIds]);

  const formatMoneyWithCurrency = useCallback((amount: number, currency: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return '';
    try {
      return new Intl.NumberFormat('es', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `${currency} ${amount.toFixed(2)}`;
    }
  }, []);

  const formatOptionValue = useCallback((opt: ActionOption, fallbackCurrency?: string) => {
    const value = Number(opt.inventoryValue);
    if (!Number.isFinite(value) || value <= 0) return 'Sin valor estimado';
    const sourceCurrency = String(opt.currency || fallbackCurrency || 'USD').toUpperCase();
    const targetCurrency = String(preferredCurrency || fallbackCurrency || sourceCurrency || 'USD').toUpperCase();
    const converted = convertAmount(value, sourceCurrency, targetCurrency);
    if (!Number.isFinite(converted) || converted <= 0) {
      return formatMoneyWithCurrency(value, sourceCurrency);
    }
    return formatMoneyWithCurrency(converted, targetCurrency);
  }, [convertAmount, formatMoneyWithCurrency, preferredCurrency]);

  const toggleSelectedOption = useCallback((userItemId: string) => {
    setSelectedOptionIds((prev) =>
      prev.includes(userItemId)
        ? prev.filter((id) => id !== userItemId)
        : [...prev, userItemId],
    );
  }, []);

  const selectedCount = selectedOptionIds.length;

  const isConfirmDisabled = useMemo(() => {
    if (!actionEntry) return true;
    if (submittingOfferId === actionEntry.id) return true;
    if (actionEntry.status === 'ForTrade') {
      return actionOptions.length === 0 || selectedCount === 0;
    }
    if (actionEntry.status === 'ForAuction') {
      const offeredAmount = Number(offerAmount);
      const hasPositiveAmount = Number.isFinite(offeredAmount) && offeredAmount > 0;
      const hasOfferedItems = selectedCount > 0;
      return !hasPositiveAmount && !hasOfferedItems;
    }
    return false;
  }, [actionEntry, actionOptions.length, offerAmount, selectedCount, submittingOfferId]);

  const handleMarketAction = useCallback(async (entry: MarketplaceItem) => {
    if (!tradingUserId) {
      setError('Debes iniciar sesión para enviar solicitudes de mercado.');
      return;
    }

    if (submittingOfferId) {
      return;
    }

    if (entry.status === 'Trading') {
      setError('Este elemento ya está en transacción y no recibe nuevas ofertas.');
      return;
    }

    setSubmittingOfferId(entry.id);
    setError(null);

    try {
      if (entry.status === 'ForTrade') {
        const options = mapExchangeOptions(entry);
        setActionOptions(options);
        setSelectedOptionIds(options[0]?.userItemId ? [options[0].userItemId] : []);
        setOfferAmount('');
        setActionEntry(entry);
        return;
      }

      if (entry.status === 'ForSale') {
        await tradingApi.createOffer({
          toUserId: entry.userId,
          ...buildOfferTarget(entry),
          offerType: 'PURCHASE',
        });
        await removeItemWithAbsorbTransition(entry.id);
        return;
      }

      const options = mapExchangeOptions(entry);
      setActionOptions(options);
      setSelectedOptionIds(options[0]?.userItemId ? [options[0].userItemId] : []);
      setOfferAmount('0');
      setActionEntry(entry);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo enviar la solicitud.';
      setError(message);
    } finally {
      setSubmittingOfferId(null);
    }
  }, [mapExchangeOptions, removeItemWithAbsorbTransition, submittingOfferId, tradingUserId]);

  const submitPanelAction = useCallback(async () => {
    if (!actionEntry || !tradingUserId) return;

    setSubmittingOfferId(actionEntry.id);
    setError(null);

    try {
      if (actionEntry.status === 'ForTrade') {
        if (selectedOptionIds.length === 0) {
          setError('Debes seleccionar al menos un item para intercambio.');
          return;
        }
        await tradingApi.createOffer({
          toUserId: actionEntry.userId,
          ...buildOfferTarget(actionEntry),
          offerType: 'EXCHANGE',
          offeredUserItemIds: selectedOptionIds,
          message: 'Solicitud de intercambio enviada desde vitrina pública mobile.',
        });
      } else if (actionEntry.status === 'ForAuction') {
        const offeredAmount = Number(offerAmount);
        const hasPositiveAmount = Number.isFinite(offeredAmount) && offeredAmount > 0;
        const hasOfferedItems = selectedOptionIds.length > 0;
        if (!hasPositiveAmount && !hasOfferedItems) {
          setError('Debes ofertar dinero mayor a 0 o al menos un elemento.');
          return;
        }
        await tradingApi.createOffer({
          toUserId: actionEntry.userId,
          ...buildOfferTarget(actionEntry),
          offerType: 'BID',
          offeredAmount: hasPositiveAmount ? offeredAmount : undefined,
          offeredUserItemIds: selectedOptionIds.length ? selectedOptionIds : undefined,
          currency: preferredCurrency || actionEntry.currency || 'USD',
          message: 'Oferta de puja enviada desde vitrina pública mobile.',
        });
      }
      await removeItemWithAbsorbTransition(actionEntry.id);
      if (selectedOptionIds.length > 0) {
        setCommittedOfferedItemIds((prev) => {
          const next = new Set(prev);
          for (const offeredId of selectedOptionIds) {
            next.add(offeredId);
          }
          return next;
        });
      }
      setSelectedOptionIds([]);
      setActionEntry(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    } finally {
      setSubmittingOfferId(null);
    }
  }, [actionEntry, offerAmount, preferredCurrency, removeItemWithAbsorbTransition, selectedOptionIds, tradingUserId]);

  const handleStageLayout = useCallback((event: import('react-native').LayoutChangeEvent) => {
    const { width: layoutWidth, height: layoutHeight } = event.nativeEvent.layout;
    setStageDimensions((prev) => {
      if (prev.width === layoutWidth && prev.height === layoutHeight) return prev;
      return { width: layoutWidth, height: layoutHeight };
    });
  }, []);

  /* ---------------- TRANSICIÓN LIMPIA CON AURA Y FADE ---------------- */

  const moveDeck = useCallback((direction: 'left' | 'right') => {
    setDeckIndex((prev) => {
      if (deckItems.length === 0) return 0;
      if (direction === 'left') {
        return (prev + 1) % deckItems.length;
      }
      return (prev - 1 + deckItems.length) % deckItems.length;
    });
    swipe.setValue(0);
  }, [deckItems.length, swipe]);

  const transitionToNextCard = useCallback(
    (direction: 'left' | 'right' = 'right') => {
      if (deckItems.length === 0 || isTransitioning.current) return;

      isTransitioning.current = true;
      setAuraReady(false);
      // direction 'right' (gesture.dx > 0) → user pulled card right → previous card enters from left.
      // 'left' (gesture.dx < 0) → next card enters from right.
      // Only the focused card is mounted; we slide it out, rotate the deck index,
      // pre-place the new card on the opposite side, then slide it in. No peek of
      // neighbors, no mounted siblings that could capture touch.
      const exitDistance = cardWidth + 48;
      const outX = direction === 'right' ? exitDistance : -exitDistance;
      const inX = direction === 'right' ? -exitDistance : exitDistance;

      swipe.stopAnimation();
      cardOpacity.stopAnimation();

      Animated.parallel([
        Animated.timing(swipe, {
          toValue: outX,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(cardOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished: outFinished }) => {
        if (!outFinished) {
          // Slide-out was interrupted (e.g. unmount). Restore safe state.
          swipe.setValue(0);
          cardOpacity.setValue(1);
          isTransitioning.current = false;
          setAuraReady(true);
          return;
        }

        // ANTI-FLICKER PROTOCOL (mandatory order, do not reorder):
        //
        //   1. Park the animated values at the new card's start position
        //      (off-screen, opacity 0) BEFORE changing the React index.
        //      This guarantees that when the next React commit mounts the
        //      new card, both the JS-side props and the native-side shadow
        //      transforms describe the same invisible parked position.
        //
        //   2. Commit the new deck index. The new content mounts, but it
        //      has opacity 0 so nothing visual can leak in.
        //
        //   3. Wait two animation frames before kicking the slide-in
        //      animation. The first frame lets React flush the new card
        //      tree; the second lets the native driver paint the parked
        //      transform. Only after that is it safe to animate to home.
        //
        // This is the deterministic recipe — never the inverse — that
        // eliminates the one-frame "old transform + new content" flash.
        swipe.setValue(inX);
        cardOpacity.setValue(0);
        moveDeck(direction);

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            Animated.parallel([
              Animated.timing(swipe, {
                toValue: 0,
                duration: 240,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(cardOpacity, {
                toValue: 1,
                duration: 260,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
            ]).start(({ finished }) => {
              // Defensive: even if the animation is interrupted, leave the
              // deck in a usable state (next gesture must be accepted).
              isTransitioning.current = false;
              if (!finished) {
                swipe.setValue(0);
                cardOpacity.setValue(1);
              }
              setAuraReady(true);
            });
          });
        });
      });
    },
    [cardOpacity, cardWidth, deckItems.length, moveDeck, swipe],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onPanResponderGrant: () => {
          if (isTransitioning.current) return;
          swipe.stopAnimation();
        },
        onMoveShouldSetPanResponder: (_, gesture) => {
          if (isTransitioning.current) return false;
          const absDx = Math.abs(gesture.dx);
          const absDy = Math.abs(gesture.dy);
          return absDx > 6 && absDx > absDy;
        },
        onPanResponderMove: (_, gesture) => {
          if (isTransitioning.current) return;
          const clampedX = Math.max(-width * 0.95, Math.min(width * 0.95, gesture.dx));
          swipe.setValue(clampedX);
        },
        onPanResponderRelease: (_, gesture) => {
          if (isTransitioning.current) return;
          const threshold = Math.min(76, width * 0.18);
          if (gesture.dx > threshold) {
            transitionToNextCard('right');
            return;
          }
          if (gesture.dx < -threshold) {
            transitionToNextCard('left');
            return;
          }
          Animated.spring(swipe, {
            toValue: 0,
            friction: 6,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          if (isTransitioning.current) return;
          Animated.spring(swipe, {
            toValue: 0,
            friction: 6,
            useNativeDriver: true,
          }).start();
        },
      }),
    [swipe, transitionToNextCard, width],
  );

  /* ---------------- RENDER CARD ---------------- */

  // ── Mi Vitrina inspector wiring ──────────────────────────────────────────
  // Each Mi Vitrina card IS a single user copy. The MarketplaceItem already
  // carries every field needed to render the library inspector, so we
  // synthesize the DisplayItem/DisplayCollection synchronously here. No async
  // hydration → no transitional "wishlist / not owned" flash.

  const buildDisplayItemFromMarketplace = useCallback((item: MarketplaceItem): DisplayItem => {
    const createdAt = item.createdAt ? new Date(item.createdAt).toISOString() : new Date().toISOString();
    const updatedAt = item.updatedAt ? new Date(item.updatedAt).toISOString() : new Date().toISOString();
    return {
      Id: item.id,
      UserId: item.userId,
      ItemId: item.entityId || item.id,
      ItemVersionId: item.type === 'itemVersion' ? (item.entityId || item.id) : undefined,
      Status: item.status as DisplayItem['Status'],
      Condition: item.condition as DisplayItem['Condition'],
      AcquisitionType: (item.acquisitionType || 'Unknown') as DisplayItem['AcquisitionType'],
      PricePaid: item.pricePaid,
      Currency: item.currency,
      CurrentEstimatedValue: item.currentEstimatedValue ?? item.inventoryValue,
      Location: item.location,
      Nickname: item.nickname,
      Notes: item.notes,
      SpecialCharacteristics: item.specialCharacteristics,
      CreatedAt: createdAt,
      UpdatedAt: updatedAt,
      Item: {
        Id: item.entityId || item.id,
        Number: item.itemNumber,
        Year: item.collectionYear,
        Name: item.name,
        ImageUrl: item.imageUrl,
        Description: item.description,
        Rarity: item.rarity,
        MarketPriceMin: item.marketMinPrice ?? null,
        MarketPriceMax: item.marketMaxPrice ?? null,
        MarketPriceAvg: item.marketAvgPrice ?? null,
        MarketPriceCurrency: item.currency,
        CollectionId: item.collectionId || '',
        Collection: item.collectionName
          ? {
              Id: item.collectionId || '',
              Name: item.collectionName,
              Year: item.collectionYear,
              PublisherName: item.publisherName,
              CollectionTagName: item.collectionTagName,
              TagName: item.collectionTagName,
            }
          : undefined,
      },
      InventoryPrimaryImageUrl: item.imageUrl,
    } as DisplayItem;
  }, []);

  const handleOpenInspector = useCallback((item: MarketplaceItem, origin: InspectorOrigin) => {
    setInspectorOrigin(origin);
    if (item.type === 'collection') {
      // Build a DisplayCollection-shaped object so CollectionInspector behaves
      // the same as in Biblioteca. In Vitrina the copy IS this collection.
      const userCollection: DisplayCollection = {
        Id: item.id,
        UserId: item.userId,
        CollectionId: item.collectionId || item.entityId,
        Status: item.status,
        AcquisitionType: item.acquisitionType || 'Unknown',
        Condition: item.condition || 'NearMint',
        Nickname: item.nickname,
        PublisherName: item.publisherName,
        CollectionTagName: item.collectionTagName,
        TagName: item.collectionTagName,
        PricePaid: item.pricePaid,
        Currency: item.currency,
        CurrentEstimatedValue: item.currentEstimatedValue,
        Location: item.location,
        Notes: item.notes,
        SpecialCharacteristics: item.specialCharacteristics,
        CreatedAt: item.createdAt ? new Date(item.createdAt).toISOString() : new Date().toISOString(),
        UpdatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : new Date().toISOString(),
        InventoryPrimaryImageUrl: item.imageUrl,
        OwnedItemsCount: item.ownedItemsCount,
        TotalItemsCount: item.itemsCount,
        CompletionPercentage: item.collectionCompletion,
        Collection: {
          Id: item.collectionId || item.entityId,
          Name: item.collectionName || item.name,
          Year: item.collectionYear,
          Rarity: item.rarity,
          PrimaryImageUrl: item.imageUrl,
          ImageUrl: item.imageUrl,
          PublisherName: item.publisherName,
          CollectionTagName: item.collectionTagName,
          TagName: item.collectionTagName,
        },
      };
      setCollectionInspector(userCollection);
      setItemInspector(null);
      setInspectorCopies([]);
      setInspectorCopyId(null);
      return;
    }

    // Build TemplateItem (catalog reference) from MarketplaceItem.
    const template: TemplateItem = {
      id: item.entityId || item.id,
      name: item.name,
      number: item.itemNumber,
      imageUrl: item.imageUrl,
      description: item.description,
      rarity: item.rarity,
      collectionId: item.collectionId,
      collectionName: item.collectionName,
      publisherName: item.publisherName,
      itemVersionId: item.type === 'itemVersion' ? (item.entityId || item.id) : undefined,
      subset: item.subset,
      isChase: item.isChase,
      isPromo: item.isPromo,
      isError: item.isError,
      collection: item.collectionName
        ? { name: item.collectionName, year: item.collectionYear }
        : undefined,
      marketPriceMin: item.marketMinPrice,
      marketPriceMax: item.marketMaxPrice,
      marketPriceAvg: item.marketAvgPrice,
      marketPriceCurrency: item.currency,
    };

    setCollectionInspector(null);
    if (showcaseMode === 'mine') {
      const synthesized = buildDisplayItemFromMarketplace(item);
      // Set copies BEFORE itemInspector so the inspector's first render
      // already sees `copies.length === 1` and never hits the empty/wishlist
      // fallback branch.
      setInspectorCopies([synthesized]);
      setInspectorCopyId(synthesized.Id);
    } else {
      setInspectorCopies([]);
      setInspectorCopyId(null);
    }
    setItemInspector(template);
  }, [buildDisplayItemFromMarketplace, showcaseMode]);

  const handleLongPressCard = useCallback(
    (item: MarketplaceItem, event: GestureResponderEvent) => {
      Animated.sequence([
        Animated.timing(pressScale, {
          toValue: 0.96,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.timing(pressScale, {
          toValue: 1,
          duration: 90,
          useNativeDriver: true,
        }),
      ]).start(() => {
        handleOpenInspector(item, {
          x: event.nativeEvent.pageX,
          y: event.nativeEvent.pageY,
        });
      });
    },
    [handleOpenInspector, pressScale],
  );

  const renderMarketCard = (item: MarketplaceItem, options?: { gridWidth?: number; gridHeight?: number; hideAction?: boolean }) => {
    const completion = Number.isFinite(Number(item.collectionCompletion))
      ? Number(item.collectionCompletion)
      : item.perfectMatch
        ? 100
        : item.mutualMatch
          ? 92
          : item.needsItem
            ? 78
            : 60;
    const highlight = resolveHighlight(item);
    const matchLevel: 'none' | 'match' | 'full-match' =
      highlight === 'gold' ? 'full-match' : highlight === 'orange' ? 'match' : 'none';
    const pulseAura = matchLevel === 'full-match' && resolvePulse(item);
    const widthOverride = options?.gridWidth ?? cardWidth;
    const heightOverride = options?.gridHeight ?? cardHeight;
    const hideAction = options?.hideAction === true;

    if (item.type === 'collection') {
      return (
        <CollectionShowcaseCard
          key={`collection-${item.id}`}
          name={item.name}
          tagName={item.collectionTagName}
          distanceKm={item.distanceKm}
          distanceLabel={item.distanceLabel}
          ownerDisplayName={item.ownerDisplayName}
          ownerAvatarUrl={item.ownerAvatarUrl}
          ownerCity={item.ownerCity}
          ownerCountry={item.ownerCountry}
          imageUrl={item.imageUrl}
          completionPercentage={completion}
          collectionMarketValue={item.collectionMarketValue}
          collectionInventoryValue={item.collectionInventoryValue}
          currency={item.currency}
          status={item.status}
          publisherName={item.publisherName}
          year={item.collectionYear}
          itemsCount={item.itemsCount}
          ownedItemsCount={item.ownedItemsCount}
          cardWidthOverride={widthOverride}
          cardHeightOverride={heightOverride}
          matchLevel={matchLevel}
          pulseAura={pulseAura}
          auraEnabled={auraReady}
          onAction={hideAction ? undefined : () => void handleMarketAction(item)}
          actionLabel={hideAction ? undefined : getActionLabel(item.status)}
          actionAccent={matchLevel !== 'none'}
          actionDisabled={item.status === 'Trading' || submittingOfferId === item.id}
          actionLoading={false}
          onLongPress={(event) => handleLongPressCard(item, event)}
        />
      );
    }

    return (
      <ItemShowcaseCard
        key={`item-${item.id}`}
        name={item.name}
        itemNumber={item.itemNumber}
        collectionName={item.collectionName}
        distanceKm={item.distanceKm}
        distanceLabel={item.distanceLabel}
        ownerDisplayName={item.ownerDisplayName}
        ownerAvatarUrl={item.ownerAvatarUrl}
        ownerCity={item.ownerCity}
        ownerCountry={item.ownerCountry}
        imageUrl={item.imageUrl}
        condition={item.condition}
        rarity={item.rarity}
        templateMarketValue={item.templateMarketValue ?? item.marketAvgPrice}
        inventoryValue={item.inventoryValue ?? item.currentEstimatedValue}
        currency={item.currency}
        status={item.status}
        publisherName={item.publisherName}
        year={item.collectionYear}
        cardWidthOverride={widthOverride}
        cardHeightOverride={heightOverride}
        matchLevel={matchLevel}
        pulseAura={pulseAura}
        auraEnabled={auraReady}
        onAction={hideAction ? undefined : () => void handleMarketAction(item)}
        actionLabel={hideAction ? undefined : getActionLabel(item.status)}
        actionAccent={matchLevel !== 'none'}
        actionDisabled={item.status === 'Trading' || submittingOfferId === item.id}
        actionLoading={false}
        onLongPress={(event) => handleLongPressCard(item, event)}
      />
    );
  };

  const openSponsoredCta = useCallback(async (url?: string | null) => {
    if (!url) return;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        throw new Error('unsupported_url');
      }
      await Linking.openURL(url);
    } catch {
      setError(t('publicShowcase.errorAdCta'));
    }
  }, [t]);

  const renderSponsoredCard = (adCard: SponsoredHomeCard) => {
    const title = adCard.payload.title || t('home.feedSponsored');
    const ctaLabel = adCard.payload.ctaLabel || t('publicShowcase.adCtaFallback');

    return (
      <View style={[styles.sponsoredDeckCard, { borderColor: palette.collectorAccent, backgroundColor: `${palette.collectorAccent}22` }]}>
        <Text style={[styles.sponsoredTag, { color: palette.collectorAccent }]}>{t('home.feedSponsored')}</Text>
        <Text style={[styles.sponsoredTitle, { color: palette.ivoryWhite }]}>{title}</Text>
        {adCard.payload.body ? (
          <Text style={[styles.sponsoredBody, { color: palette.textSecondary }]}>{adCard.payload.body}</Text>
        ) : null}
        {adCard.payload.imageUrl ? (
          <CachedImage source={{ uri: adCard.payload.imageUrl }} style={styles.sponsoredImage} resizeMode="cover" />
        ) : null}
        {adCard.payload.ctaUrl ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => void openSponsoredCta(adCard.payload.ctaUrl)}
            style={[styles.sponsoredButton, { backgroundColor: palette.collectorAccent }]}
          >
            <Text style={[styles.sponsoredButtonText, { color: palette.accentForeground }]}>{ctaLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const renderDeckCard = (card: ShowcaseDeckCard) => {
    if (card.kind === 'sponsored') {
      return renderSponsoredCard(card.ad);
    }
    return renderMarketCard(card.item);
  };

  /* ---------------- DISCOVERY STACK VIEW ---------------- */

  const showcaseModeChips = useMemo(
    () => [
      {
        key: 'mode-public',
        icon: 'cart-outline' as const,
        label: t('publicShowcase.modePublicChip'),
        tone: showcaseMode === 'public' ? ('cta' as const) : ('info' as const),
        active: showcaseMode === 'public',
        onPress: () => setShowcaseMode('public'),
      },
      {
        key: 'mode-mine',
        icon: 'cube-outline' as const,
        label: t('publicShowcase.modeShowcaseChip'),
        tone: showcaseMode === 'mine' ? ('cta' as const) : ('info' as const),
        active: showcaseMode === 'mine',
        onPress: () => setShowcaseMode('mine'),
      },
    ],
    [showcaseMode, t],
  );

  const showcaseHeaderTitle = showcaseMode === 'public'
    ? t('publicShowcase.modePublicTitle')
    : t('publicShowcase.modeShowcaseTitle');

  const showcaseHeaderOverlay = useMemo(
    () => <CollectorLayerHeader title={showcaseHeaderTitle} header={{ chips: showcaseModeChips }} />,
    [showcaseHeaderTitle, showcaseModeChips],
  );
  const showcaseWelcomeTabKey = showcaseMode === 'public' ? 'PublicShowcase' : 'MyShowcase';

  useHeaderOverlay({ ownerId: headerOwnerId, content: showcaseHeaderOverlay, priority: 10 });

  const gridGutter = 14;
  const gridGap = 10;
  const gridCardWidth = Math.floor((effectiveScreenWidth - gridGutter * 2 - gridGap) / 2);
  const gridImageHeight = Math.round(gridCardWidth * (150 / 160));

  const formatPriceForGrid = useCallback((value?: number, currency?: string): string => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return '—';
    const code = String(currency || 'USD').toUpperCase();
    try {
      const amount = new Intl.NumberFormat('es-CO', {
        maximumFractionDigits: 0,
      }).format(numeric);
      return `${code} ${amount}`;
    } catch {
      return `${code} ${Math.round(numeric)}`;
    }
  }, []);

  const formatPriceAmount = useCallback((value?: number): string | undefined => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return undefined;
    try {
      return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(numeric);
    } catch {
      return String(Math.round(numeric));
    }
  }, []);

  const normalizeCurrency = useCallback((currency?: string): string | undefined => {
    const code = String(currency || '').trim().toUpperCase();
    return code || undefined;
  }, []);

  const resolveMarketStatusIcon = useCallback((status?: MarketplaceItem['status']) => {
    if (status === 'ForSale') return 'pricetag-outline' as const;
    if (status === 'ForTrade') return 'swap-horizontal-outline' as const;
    if (status === 'ForAuction') return 'gavel';
    if (status === 'Trading') return 'time-outline' as const;
    return undefined;
  }, []);

  const renderMineGridItem = useCallback((item: MarketplaceItem) => {
    const priceLine = formatPriceForGrid(
      item.inventoryValue ?? item.currentEstimatedValue ?? item.templateMarketValue ?? item.marketAvgPrice,
      item.currency,
    );
    const priceStatusIcon = resolveMarketStatusIcon(item.status);

    if (item.type === 'collection') {
      return (
        <CollectionCard
          name={item.name}
          tagName={item.collectionTagName}
          nickname={item.nickname}
          imageUrl={item.imageUrl}
          manufacturer={item.publisherName}
          year={item.collectionYear}
          itemsCount={item.itemsCount}
          ownedItemsCount={item.ownedItemsCount}
          completionPercentage={item.collectionCompletion}
          size="compact"
          cardWidthOverride={gridCardWidth}
          imageHeightOverride={gridImageHeight}
          priceLine={priceLine}
          priceStatusIcon={priceStatusIcon}
          onLongPress={(event) => handleLongPressCard(item, event)}
        />
      );
    }

    return (
      <ItemCard
        name={item.name}
        number={item.itemNumber}
        tagName={item.collectionTagName}
        nickname={item.nickname}
        collectionName={item.collectionName}
        manufacturer={item.publisherName}
        year={item.collectionYear}
        rarity={item.rarity}
        imageUrl={item.imageUrl}
        owned
        size="compact"
        cardWidthOverride={gridCardWidth}
        imageHeightOverride={gridImageHeight}
        priceLine={priceLine}
        priceStatusIcon={priceStatusIcon}
        onLongPress={(event) => handleLongPressCard(item, event)}
      />
    );
  }, [formatPriceForGrid, gridCardWidth, gridImageHeight, handleLongPressCard, resolveMarketStatusIcon]);

  // Keep the current surface visible during background refreshes. We only
  // block with ApiDataTab when there is no deck data to render yet.
  const hasDeckData = deckItems.length > 0;
  const shouldBlockWithWelcome = !hasDeckData;

  // Global canonical pattern: loading/error/empty resolved by ApiDataTab +
  // TabWelcome, but only for first-load/empty states.
  if (shouldBlockWithWelcome) {
    return (
      <ApiDataTab
        title={showcaseWelcomeTabKey}
        loading={loading}
        error={error}
        onRefresh={() => void fetchMarketplace()}
      >
        {/* empty -> ApiDataTab renders TabWelcome using showcaseWelcomeTabKey */}
      </ApiDataTab>
    );
  }

  const renderDiscoveryStack = () => {
    const length = deckItems.length;
    const currentItem = deckItems[((deckIndex % length) + length) % length];

    return (
      <View style={[styles.stage, { paddingHorizontal: horizontalFree }]} onLayout={handleStageLayout}>
        {/* Clipping window — only the focused card is ever visible. The card
            slides out beyond this window during transitions; neighbors are not
            mounted at all, so they cannot bleed visually or capture touches. */}
        <View style={[styles.deckWindow, { width: cardWidth, height: cardHeight }]}>
          <Animated.View
            {...panResponder.panHandlers}
            style={[
              styles.cardWrapper,
              {
                width: cardWidth,
                height: cardHeight,
                opacity: cardOpacity,
                transform: [
                  { translateX: swipe },
                  { scale: pressScale },
                  { scale: absorbScale },
                ],
              },
            ]}
          >
            {renderDeckCard(currentItem)}
          </Animated.View>
        </View>
      </View>
    );
  };

  const renderMineGrid = () => {
    const mineItems = privateMarketItems;
    return (
      <FlatList
        key="mine-grid-2col"
        data={mineItems}
        keyExtractor={(item) => `mine-${item.id}`}
        numColumns={2}
        columnWrapperStyle={{ gap: gridGap, paddingHorizontal: gridGutter, marginBottom: gridGap }}
        contentContainerStyle={{ paddingTop: gridGutter, paddingBottom: gridGutter + 12 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={{ width: gridCardWidth }}>
            {renderMineGridItem(item)}
          </View>
        )}
      />
    );
  };

  const renderMineList = () => {
    const mineItems = privateMarketItems;
    return (
      <FlatList
        key="mine-list-1col"
        data={mineItems}
        keyExtractor={(item) => `mine-list-${item.id}`}
        contentContainerStyle={{ paddingTop: gridGutter, paddingBottom: gridGutter + 12 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const rawValue = item.inventoryValue ?? item.currentEstimatedValue ?? item.templateMarketValue ?? item.marketAvgPrice;
          const priceAmount = formatPriceAmount(rawValue);
          const priceCurrency = priceAmount ? normalizeCurrency(item.currency) || 'USD' : undefined;
          const priceStatusIcon = resolveMarketStatusIcon(item.status);
          if (item.type === 'collection') {
            return (
              <MiVitrinaCollectionList
                id={item.id}
                name={item.name}
                tagName={item.collectionTagName}
                nickname={item.nickname}
                imageUrl={item.imageUrl}
                manufacturer={item.publisherName}
                year={item.collectionYear}
                priceCurrency={priceCurrency}
                priceAmount={priceAmount}
                priceStatusIcon={priceStatusIcon}
                onLongPress={(event) => handleLongPressCard(item, event)}
                delayLongPress={180}
              />
            );
          }
          return (
            <MiVitrinaItemList
              id={item.id}
              name={item.name}
              number={item.itemNumber}
              nickname={item.nickname}
              imageUrl={item.imageUrl}
              collectionName={item.collectionName}
              manufacturer={item.publisherName}
              year={item.collectionYear}
              rarity={item.rarity}
              priceCurrency={priceCurrency}
              priceAmount={priceAmount}
              priceStatusIcon={priceStatusIcon}
              onLongPress={(event) => handleLongPressCard(item, event)}
              delayLongPress={180}
            />
          );
        }}
      />
    );
  };

  const renderMineSurface = () => (
    <PinchGestureHandler onHandlerStateChange={onPinchStateChange}>
      <View collapsable={false} style={{ flex: 1 }}>
        <ViewModeTransition mode={viewMode} style={{ flex: 1 }}>
          {viewMode === 'card' ? renderMineGrid() : renderMineList()}
        </ViewModeTransition>
      </View>
    </PinchGestureHandler>
  );



  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={{ flex: 1 }} edges={['left', 'right']}>
          <View
            style={styles.contentLayer}
          >
            <View style={{ height: globalTopInset }} />
            {showcaseMode === 'mine' ? renderMineSurface() : renderDiscoveryStack()}
            <View style={{ height: menuHeight }} />
          </View>
        </SafeAreaView>
      </View>

      <Modal
        visible={!!actionEntry}
        transparent
        animationType="fade"
        onRequestClose={() => setActionEntry(null)}
      >
        {actionEntry ? (
          <Pressable style={styles.sheetOverlay} onPress={() => setActionEntry(null)}>
            <Pressable
              style={[
                styles.sheetCard,
                {
                  backgroundColor: withAlpha(palette.collectorSurface, 0.98),
                  borderColor: withAlpha(palette.collectorBorderSoft, 0.62),
                },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHeader}>
                <View style={{ width: 20 }} />
                <Text
                  style={[styles.sheetTitle, { color: palette.collectorTextHeading }]}
                  numberOfLines={1}
                >
                  {actionEntry.status === 'ForTrade'
                    ? t('publicShowcase.sheet.titleTrade')
                    : t('publicShowcase.sheet.titleAuction')}
                </Text>
                <TouchableOpacity
                  onPress={() => setActionEntry(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={20} color={palette.collectorTextMeta} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.sheetOptions}
                contentContainerStyle={styles.sheetOptionsContent}
              >
                {actionOptions.length === 0 ? (
                  <Text style={[styles.sheetEmptyText, { color: palette.collectorTextMeta }]}>
                    {t('publicShowcase.sheet.empty')}
                  </Text>
                ) : (
                  actionOptions.map((opt, idx) => {
                    const isSelected = selectedOptionIds.includes(opt.userItemId);
                    // Title row: "NNN · ItemName" (padded number, matches the
                    // pattern used across Items/CollectionItems lists).
                    const numberLabel = formatItemNumber(opt.itemNumber);
                    const titleLine = [numberLabel, opt.name].filter(Boolean).join(' · ');
                    // Secondary row: "Collection · Tag" (tag falls back when
                    // backend hasn't denormalized it yet).
                    const collectionLabel =
                      opt.collectionName || t('publicShowcase.sheet.collectionFallback');
                    const tagLabel = opt.collectionTagName?.trim();
                    const collectionLine = tagLabel
                      ? `${collectionLabel} · ${tagLabel}`
                      : collectionLabel;
                    // Tertiary row: "Rarity · Condition · Price".
                    const detailLine = [
                      opt.rarity || t('publicShowcase.sheet.rarityFallback'),
                      opt.condition || t('publicShowcase.sheet.conditionFallback'),
                      formatOptionValue(opt, actionEntry.currency),
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <TouchableOpacity
                        key={opt.userItemId}
                        activeOpacity={0.85}
                        onPress={() => toggleSelectedOption(opt.userItemId)}
                        style={[
                          styles.sheetPickRow,
                          idx > 0 && {
                            borderTopColor: withAlpha(palette.collectorBorderSoft, 0.25),
                            borderTopWidth: StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        <View style={[styles.sheetIconBox, { overflow: 'visible' }]}>
                          {opt.imageUrl ? (
                            <CachedImage
                              source={{ uri: opt.imageUrl }}
                              style={{ width: '100%', height: '100%', borderRadius: 8 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <Ionicons name="cube-outline" size={32} color={palette.pastelGold} />
                          )}
                          {opt.nickname ? (() => {
                            const markerFontSize = 9;
                            const markerMetrics = buildListMarkerMetrics(72, markerFontSize);
                            const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
                            return (
                              <ListBrushMarker
                                label={String(opt.nickname).slice(0, 10)}
                                textColor={markerColors.textColor}
                                brushColor={markerColors.brushColor}
                                strokeColor={markerColors.strokeColor}
                                fontSize={markerFontSize}
                                lineHeight={markerMetrics.lineHeight}
                                top={6}
                                left={0}
                                width={markerMetrics.brushWidth}
                                height={markerMetrics.height}
                              />
                            );
                          })() : null}
                        </View>
                        <View style={styles.sheetRowBody}>
                          <Text
                            style={[styles.sheetRowLabel, { color: palette.ivoryWhite }]}
                            numberOfLines={1}
                          >
                            {titleLine || opt.name}
                          </Text>
                          <Text
                            style={[styles.sheetRowHint, { color: palette.collectorTextMeta }]}
                            numberOfLines={1}
                          >
                            {collectionLine}
                          </Text>
                          <Text
                            style={[styles.sheetRowHint, { color: palette.collectorTextMeta }]}
                            numberOfLines={1}
                          >
                            {detailLine}
                          </Text>
                        </View>
                        <Ionicons
                          name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={isSelected ? palette.pastelGold : palette.collectorTextMeta}
                        />
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>

              <View style={styles.sheetFooter}>
                <View style={[styles.summaryBox, { borderColor: palette.uiCardBorder, backgroundColor: `${palette.uiCardOverlay}55` }]}>
                  {actionEntry.status === 'ForTrade' ? (
                    <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>
                      {t('publicShowcase.sheet.summary.selectedTrade', { count: selectedCount })}
                    </Text>
                  ) : (
                    <>
                      <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>
                        {t('publicShowcase.sheet.summary.selectedAuction', { count: selectedCount })}
                      </Text>
                      <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>
                        {t('publicShowcase.sheet.summary.amountLabel')}
                      </Text>
                      <View style={styles.amountRow}>
                        <Text style={[styles.currencyPill, { color: palette.uiBadgeAccentText, borderColor: palette.uiBadgeBorder, backgroundColor: `${palette.uiBadgeBg}22` }]}>
                          {preferredCurrency}
                        </Text>
                        <TextInput
                          value={offerAmount}
                          onChangeText={setOfferAmount}
                          placeholder="0"
                          placeholderTextColor={palette.textSecondary}
                          keyboardType="decimal-pad"
                          style={[
                            styles.amountInput,
                            {
                              color: palette.ivoryWhite,
                              borderColor: palette.uiCardBorder,
                              backgroundColor: `${palette.uiCardOverlay}66`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                        {t('publicShowcase.sheet.summary.totalLabel')}: {formatMoneyWithCurrency(Number(offerAmount), preferredCurrency) || `${preferredCurrency} 0.00`}
                      </Text>
                    </>
                  )}
                </View>

                <TouchableOpacity
                  activeOpacity={0.9}
                  disabled={isConfirmDisabled}
                  onPress={() => void submitPanelAction()}
                  style={[
                    styles.confirmButton,
                    {
                      backgroundColor: palette.uiBadgeBg,
                      opacity: isConfirmDisabled ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.confirmText, { color: palette.uiBadgeAccentText }]}>
                    {t('publicShowcase.sheet.confirm')}
                  </Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>

      <CollectionInspector
        visible={!!collectionInspector}
        origin={inspectorOrigin}
        collection={collectionInspector}
        onClose={() => {
          setCollectionInspector(null);
          setInspectorOrigin(null);
        }}
      />
      <ItemInspector
        visible={!!itemInspector}
        origin={inspectorOrigin}
        item={itemInspector}
        copies={inspectorCopies}
        selectedCopyId={inspectorCopyId}
        collectionName={itemInspector?.collectionName ?? undefined}
        onClose={() => {
          setItemInspector(null);
          setInspectorOrigin(null);
          setInspectorCopies([]);
          setInspectorCopyId(null);
        }}
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  alertBox: {
    marginHorizontal: 16,
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  alertText: {
    fontSize: 13,
    fontWeight: '500',
  },
  contentLayer: {
    flex: 1,
    position: 'relative',
    overflow: 'visible',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    overflow: 'visible',
  },
  cardWrapper: {
    shadowOffset: { width: 0, height: 0 },
    zIndex: 20,
    overflow: 'visible',
  },
  // Deck window: only the focused card lives here. We keep overflow visible so
  // the premium aura halo can extend beyond the card silhouette; neighbors are
  // never mounted, so nothing else can bleed into view.
  deckWindow: {
    position: 'relative',
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyWelcomeWrap: {
    width: '100%',
    paddingHorizontal: 16,
  },
  sponsoredDeckCard: {
    width: '100%',
    height: '100%',
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 10,
  },
  sponsoredTag: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sponsoredTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
  },
  sponsoredBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  sponsoredImage: {
    width: '100%',
    height: 210,
    borderRadius: 16,
  },
  sponsoredButton: {
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginTop: 'auto',
  },
  sponsoredButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  modalOptions: {
    flex: 1,
    maxHeight: 360,
  },
  modalOptionsContent: {
    gap: 8,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  currencyPill: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '700',
  },
  amountInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingBottom: 18,
    maxHeight: '92%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 10,
  },
  sheetTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.serifSemiBold,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  sheetOptions: {
    maxHeight: 360,
    paddingHorizontal: 8,
  },
  sheetOptionsContent: {
    paddingBottom: 8,
  },
  sheetFooter: {
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 10,
  },
  sheetEmptyText: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 18,
  },
  sheetPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 14,
  },
  sheetIconBox: {
    width: 72,
    height: 72,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sheetRowBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sheetRowLabel: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sheetRowHint: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 16,
  },
  confirmButton: {
    minHeight: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
  },
  summaryBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
