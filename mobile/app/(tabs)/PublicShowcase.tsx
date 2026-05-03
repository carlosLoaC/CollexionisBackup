import { CollectionShowcaseCard } from '@/components/features/CollectionShowcase.card';
import { ItemShowcaseCard } from '@/components/features/ItemShowcase.card';
import { CollectionInspector } from '@/components/inspectors/Collection.inspector';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useI18n } from '@/contexts/I18nContext';
import { formatItemNumber } from '@/utils/format-item-number';
import { socialApi, tradingApi, type HomeFeedCard, type MarketplaceItem } from '@collexionis/lib';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useFocusEffect, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    Image,
    Linking,
    PanResponder,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type InspectorOrigin = { x: number; y: number } | null;
const ALLOWED_MARKET_STATUSES: Array<MarketplaceItem['status']> = ['ForSale', 'ForTrade', 'ForAuction'];
const SHOWCASE_CARD_RATIO = 3 / 5.5;
const CARD_SIZE_STEP = 10;

type ActionOption = {
  userItemId: string;
  name: string;
  rarity?: string;
  imageUrl?: string;
  collectionName?: string;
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
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const { contentTopInset, menuHeight } = useTabLayer();

  const profileAuthUserId = useMemo(() => authUserId || user?.id || null, [authUserId, user?.id]);
  const tradingUserId = actorId || profileAuthUserId;

  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [sponsoredCards, setSponsoredCards] = useState<SponsoredHomeCard[]>([]);
  const [adInsertionHints, setAdInsertionHints] = useState<number[]>([]);
  const [showcaseSessionDepth, setShowcaseSessionDepth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deckIndex, setDeckIndex] = useState(0);
  const [auraReady, setAuraReady] = useState(true);
  const [collectionInspector, setCollectionInspector] = useState<any | null>(null);
  const [itemInspector, setItemInspector] = useState<any | null>(null);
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
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      setError(null);
      const [response, composedFeed] = await Promise.all([
        tradingApi.getMarketplace({
          userId: tradingUserId || undefined,
          limit: 200,
          offset: 0,
        }),
        socialApi
          .getComposedHomeFeed({
            page: 1,
            limit: 24,
            placement: 'WEB_PUBLIC_SHOWCASE',
            countryCode: ((user as any)?.countryCode as string | undefined) || undefined,
            language: ((user as any)?.language as string | undefined) || 'es',
            sessionDepth: showcaseSessionDepth,
            interactionScore: 0.66,
            fatigueScore: 0.27,
            noveltyPreference: 0.74,
          })
          .catch(() => null),
      ]);

      const visibleItems = (response.items || []).filter((entry) => ALLOWED_MARKET_STATUSES.includes(entry.status));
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

      const sponsored = (composedFeed?.data || []).filter(
        (card): card is SponsoredHomeCard => card.type === 'SPONSORED_AD',
      );
      setSponsoredCards(sponsored);
      setAdInsertionHints((composedFeed?.meta?.adInsertions || []).map((insertion) => insertion.position));
      setShowcaseSessionDepth((prev) => prev + (composedFeed?.data?.length || 0));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('publicShowcase.errorLoad');
      setError(message);
      setItems([]);
      setSponsoredCards([]);
      setAdInsertionHints([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, showcaseSessionDepth, t, tradingUserId, user]);

  const loadCommittedOfferedItemIds = useCallback(async () => {
    if (!tradingUserId) {
      setCommittedOfferedItemIds(new Set());
      return;
    }

    try {
      const offers = await tradingApi.getMyOffersModel(undefined, 1, 500).catch(() => []);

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
      void fetchMarketplace();
      void refreshCurrencyContext();
      void loadCommittedOfferedItemIds();
    }, [fetchMarketplace, loadCommittedOfferedItemIds, refreshCurrencyContext]),
  );

  const deckItems = useMemo<ShowcaseDeckCard[]>(() => {
    const marketCards: ShowcaseDeckCard[] = items.map((item) => ({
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
  }, [adInsertionHints, items, sponsoredCards]);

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
    if (status === 'ForSale') return 'Comprar';
    if (status === 'ForTrade') return 'Intercambiar';
    return 'Ofertar';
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
        rarity: opt.rarity,
        imageUrl: opt.imageUrl,
        collectionName: opt.collectionName,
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

  const handleStageLayout = useCallback((event: any) => {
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
      const outX = direction === 'right' ? width * 1.05 : -width * 1.05;
      const enterFromX = direction === 'right' ? -width * 0.35 : width * 0.35;

      swipe.stopAnimation();
      cardOpacity.stopAnimation();

      Animated.parallel([
        Animated.timing(swipe, {
          toValue: outX,
          duration: 170,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(cardOpacity, {
          toValue: 0.92,
          duration: 170,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        moveDeck(direction);
        swipe.setValue(enterFromX);
        cardOpacity.setValue(0);

        Animated.parallel([
          Animated.timing(swipe, {
            toValue: 0,
            duration: 190,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(cardOpacity, {
            toValue: 1,
            duration: 190,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => {
          isTransitioning.current = false;
          setAuraReady(true);
        });
      });
    },
    [cardOpacity, deckItems.length, moveDeck, swipe, width],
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

  const handleOpenInspector = useCallback((item: MarketplaceItem, origin: InspectorOrigin) => {
    setInspectorOrigin(origin);
    if (item.type === 'collection') {
      setCollectionInspector({
        id: item.entityId || item.collectionId || item.id,
        name: item.name,
        imageUrl: item.imageUrl,
        manufacturer: item.collectionName,
        year: item.collectionYear,
        nickname: item.nickname,
        description: item.description,
      });
      setItemInspector(null);
      return;
    }

    setCollectionInspector(null);
    setItemInspector({
      id: item.entityId || item.id,
      itemId: item.entityId || item.id,
      itemVersionId: item.type === 'itemVersion' ? (item.entityId || item.id) : undefined,
      collectionId: item.collectionId,
      collectionName: item.collectionName,
      type: item.type,
      name: item.name,
      number: item.itemNumber,
      imageUrl: item.imageUrl,
      rarity: item.rarity,
      status: item.status,
    });
  }, []);

  const handleLongPressCard = useCallback(
    (item: MarketplaceItem, event: any) => {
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

  const renderMarketCard = (item: MarketplaceItem) => {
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

    if (item.type === 'collection') {
      return (
        <CollectionShowcaseCard
          key={`collection-${item.id}`}
          name={item.name}
          tagName={item.collectionTagName}
          distanceKm={item.distanceKm}
          distanceLabel={item.distanceLabel}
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
          cardWidthOverride={cardWidth}
          cardHeightOverride={cardHeight}
          matchLevel={matchLevel}
          pulseAura={pulseAura}
          auraEnabled={auraReady}
          onAction={() => void handleMarketAction(item)}
          actionLabel={getActionLabel(item.status)}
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
        imageUrl={item.imageUrl}
        condition={item.condition}
        rarity={item.rarity}
        templateMarketValue={item.templateMarketValue ?? item.marketAvgPrice}
        inventoryValue={item.inventoryValue ?? item.currentEstimatedValue}
        currency={item.currency}
        status={item.status}
        publisherName={item.publisherName}
        year={item.collectionYear}
        cardWidthOverride={cardWidth}
        cardHeightOverride={cardHeight}
        matchLevel={matchLevel}
        pulseAura={pulseAura}
        auraEnabled={auraReady}
        onAction={() => void handleMarketAction(item)}
        actionLabel={getActionLabel(item.status)}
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
          <Image source={{ uri: adCard.payload.imageUrl }} style={styles.sponsoredImage} resizeMode="cover" />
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

  const router = useRouter();
  const showcaseModeChips = useMemo(
    () => [
      {
        key: 'mode-public',
        icon: 'storefront' as const,
        label: 'Comunidad',
        tone: 'cta' as const,
      },
      {
        key: 'mode-mine',
        icon: 'grid' as const,
        label: 'Mi vitrina',
        tone: 'info' as const,
        onPress: () => router.navigate('/(tabs)/MyShowcase' as never),
      },
    ],
    [router],
  );

  const showcaseHeaderOverlay = useMemo(
    () => <CollectorLayerHeader title="menu.items.PublicShowcase" header={{ chips: showcaseModeChips }} />,
    [showcaseModeChips],
  );

  useHeaderOverlay({ ownerId: headerOwnerId, content: showcaseHeaderOverlay, priority: 20 });

  // Welcome / Welcome+Error / Loading -> patron canonico unificado del ecosistema
  if (loading || error || deckItems.length === 0) {
    return (
      <ApiDataTab
        title="menu.items.PublicShowcase"
        loading={loading}
        error={error}
        onRefresh={() => void fetchMarketplace()}
      >
        {/* empty -> ApiDataTab renders TabWelcome automatically */}
      </ApiDataTab>
    );
  }

  const renderDiscoveryStack = () => {
    const getDeckItem = (offset: number) => {
      const length = deckItems.length;
      return deckItems[(deckIndex + offset + length) % length];
    };

    const currentItem = getDeckItem(0);

    return (
      <View style={[styles.stage, { paddingHorizontal: horizontalFree }]} onLayout={handleStageLayout}>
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
    );
  };



  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={{ flex: 1 }} edges={['left', 'right']}>
          <View
            style={styles.contentLayer}
          >
            <View style={{ height: contentTopInset }} />
            {renderDiscoveryStack()}
            <View style={{ height: menuHeight }} />
          </View>
        </SafeAreaView>
      </View>

      {actionEntry ? (
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setActionEntry(null)} />
          <View style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.uiCardBorder }]}>
            <Text style={[styles.modalTitle, { color: palette.ivoryWhite }]}>
              {actionEntry.status === 'ForTrade' ? 'Proponer intercambio' : 'Configurar puja'}
            </Text>

            <ScrollView style={styles.modalOptions} contentContainerStyle={styles.modalOptionsContent}>
              {actionOptions.length === 0 ? (
                <Text style={[styles.emptyOptions, { color: palette.textSecondary }]}>No hay opciones disponibles.</Text>
              ) : (
                actionOptions.map((opt) => {
                  const isSelected = selectedOptionIds.includes(opt.userItemId);
                  const itemLine = [
                    opt.collectionName || 'Colección N/D',
                    formatItemNumber(opt.itemNumber) || null,
                    opt.rarity || null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  const detailLine = `${opt.condition || 'Sin condición'} - ${formatOptionValue(opt, actionEntry.currency)}`;

                  return (
                    <TouchableOpacity
                      key={opt.userItemId}
                      activeOpacity={0.9}
                      onPress={() => toggleSelectedOption(opt.userItemId)}
                      style={[
                        styles.optionButton,
                        {
                          borderColor: isSelected ? palette.accent : palette.uiCardBorder,
                          backgroundColor: isSelected ? palette.accent : `${palette.uiCardOverlay}55`,
                        },
                      ]}
                    >
                      <View style={styles.optionRow}>
                        {opt.imageUrl ? (
                          <Image
                            source={{ uri: opt.imageUrl }}
                            style={styles.optionImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.optionImage, { backgroundColor: `${palette.uiCardOverlay}88` }]} />
                        )}

                        <View style={styles.optionContent}>
                          <Text style={[styles.optionName, { color: isSelected ? palette.accentForeground : palette.ivoryWhite }]} numberOfLines={1}>
                            {opt.name}
                          </Text>
                          <Text style={[styles.optionMeta, { color: isSelected ? palette.accentForeground : palette.textSecondary }]} numberOfLines={1}>
                            {itemLine}
                          </Text>
                          <Text style={[styles.optionMeta, { color: isSelected ? palette.accentForeground : palette.textSecondary }]} numberOfLines={2}>
                            {detailLine}
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <View style={[styles.summaryBox, { borderColor: palette.uiCardBorder, backgroundColor: `${palette.uiCardOverlay}55` }]}>
              {actionEntry.status === 'ForTrade' ? (
                <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>Elementos seleccionados para intercambio: {selectedCount}</Text>
              ) : (
                <>
                  <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>Elementos a ofertar: {selectedCount}</Text>
                  <Text style={[styles.summaryText, { color: palette.ivoryWhite }]}>Dinero a ofertar:</Text>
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
                    Total: {formatMoneyWithCurrency(Number(offerAmount), preferredCurrency) || `${preferredCurrency} 0.00`}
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
                Confirmar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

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
        copies={[]}

        collectionName={itemInspector?.collectionName}


        onClose={() => {
          setItemInspector(null);
          setInspectorOrigin(null);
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
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 70,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    minHeight: '62%',
    maxHeight: '84%',
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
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
  modalOptions: {
    flex: 1,
    maxHeight: 360,
  },
  modalOptionsContent: {
    gap: 8,
  },
  emptyOptions: {
    fontSize: 12,
  },
  optionButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionImage: {
    width: 46,
    height: 46,
    borderRadius: 8,
  },
  optionContent: {
    flex: 1,
    minWidth: 0,
  },
  optionName: {
    fontSize: 14,
    fontWeight: '600',
  },
  optionMeta: {
    fontSize: 12,
    marginTop: 2,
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
