import { ItemCard } from '@/components/features/Item.card';
import { ItemChecklist } from '@/components/features/Item.checklist';
import { ItemList } from '@/components/features/Item.list';
import { StarCollection } from '@/components/features/StarCollection';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { useCollectionItemsViewMode } from '@/contexts/CollectionItemsViewModeContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import {
	applyServerConfirmedRemoval,
	enqueueActivateNewCopy,
	enqueueAddCopy,
	useInventoryCollection,
} from '@/stores/inventory';
import { mergeWithOverlay, subscribeOverlay } from '@/utils/entity-overlay';
import { UxTiming } from '@/constants/globals';
import { inventoryApi, wikiApi } from '@collexionis/lib';
import type { DisplayItem } from '@collexionis/lib/models';
import { useIsFocused } from '@react-navigation/native';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { useI18n } from '@/contexts/I18nContext';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { withAlpha } from '@/constants/globals';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	Animated,
	Easing,
    FlatList,
	Pressable,
    StyleSheet,
    View,
    useWindowDimensions
} from 'react-native';
import { PinchGestureHandler, State as GestureState } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

const itemCollator = new Intl.Collator('es', {
	numeric: true,
	sensitivity: 'base',
});

const normalizeItemNumber = (item: any): number | null => {
	const rawNumber = item?.number;
	if (rawNumber === undefined || rawNumber === null) return null;
	const asText = String(rawNumber).trim();
	if (!asText) return null;
	const parsed = Number(asText);
	if (Number.isFinite(parsed)) return parsed;
	const numericPrefix = asText.match(/\d+(?:\.\d+)?/);
	if (!numericPrefix) return null;
	const prefixValue = Number(numericPrefix[0]);
	return Number.isFinite(prefixValue) ? prefixValue : null;
};

const normalizeItemName = (item: any): string => {
	const rawName = item?.name;
	return String(rawName ?? '').trim();
};

const parseCountParam = (value: unknown): number | null => {
	if (value === undefined || value === null) return null;
	const parsed = Number(String(value).trim());
	if (!Number.isFinite(parsed)) return null;
	return Math.max(0, Math.round(parsed));
};

const clampPercent = (value: number): number => Math.max(0, Math.min(100, value));
const PROGRESS_REVEAL_BASE_MS = UxTiming.progressRevealBaseMs;
const NETWORK_TIMEOUT_MS = 12000;
const PRIMARY_COLLECTION_ACQUISITION_OPTIONS = [
	'Purchase',
	'Trade',
	'Gift',
	'Reward',
	'PackOpening',
	'Inheritance',
	'Promotion',
	'ManualEntry',
] as const;
const PRICE_REQUIRED_ACQUISITIONS = new Set<string>(['Purchase', 'PackOpening']);

const mapInventoryCopy = (copy: any): DisplayItem => copy as DisplayItem;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
	let timeoutId: ReturnType<typeof setTimeout> | null = null;
	const timeoutPromise = new Promise<never>((_, reject) => {
		timeoutId = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
	});
	try {
		return await Promise.race([promise, timeoutPromise]);
	} finally {
		if (timeoutId) clearTimeout(timeoutId);
	}
}

const sortItemsForDisplay = (source: any[]): any[] => {
	return [...source].sort((left, right) => {
		const leftNumber = normalizeItemNumber(left);
		const rightNumber = normalizeItemNumber(right);

		const leftHasNumber = leftNumber !== null;
		const rightHasNumber = rightNumber !== null;

		if (leftHasNumber && rightHasNumber && leftNumber !== rightNumber) {
			return leftNumber - rightNumber;
		}

		if (leftHasNumber !== rightHasNumber) {
			return leftHasNumber ? -1 : 1;
		}

		const leftName = normalizeItemName(left);
		const rightName = normalizeItemName(right);
		const byName = itemCollator.compare(leftName, rightName);
		if (byName !== 0) return byName;

		return itemCollator.compare(String(left?.id ?? ''), String(right?.id ?? ''));
	});
};

export default function CollectionItemsScreen() {
	const palette = useThemePalette();
	const { t } = useI18n();
	const { height, width } = useWindowDimensions();
	const ui = useCollectorResponsive();
	const { user, actorId } = useAuth();
	const { preferredCurrency } = useCurrencyRates(user?.authUserId || user?.id || null);
	const router = useRouter();
	const isFocused = useIsFocused();
	const params = useLocalSearchParams<{
		collectionId?: string;
		collectionName?: string;
		userCollectionId?: string;
		focusNew?: string;
		initialOwnedItems?: string;
		initialTotalItems?: string;
		initialCopiesCount?: string;
		unappraisedOnly?: string;
	}>();
	const collectionId = params?.collectionId;
	const collectionName = params?.collectionName;
	const userCollectionId = params?.userCollectionId;
	// Unappraised-only is a transient view mode that can ONLY be entered via
	// the "ver lista" deep-link from the Collection inspector.
	// Rules:
	//   • Never initialize from the URL param directly — the tab screen stays
	//     mounted and useLocalSearchParams can return stale params from a
	//     previous navigation, which would activate the filter unexpectedly.
	//   • Activate only when the param transitions TO '1' while the current
	//     routeProgressKey matches (same collection).
	//   • Reset to false whenever routeProgressKey changes (new collection).
	const [unappraisedOnly, setUnappraisedOnly] = useState(false);
	const prevRouteProgressKeyRef = useRef<string | null>(null);
	const routeProgressKey = useMemo(
		() => `${String(collectionId || '')}::${String(userCollectionId || '')}`,
		[collectionId, userCollectionId],
	);
	useEffect(() => {
		// New collection opened → always reset the filter.
		if (prevRouteProgressKeyRef.current !== null && prevRouteProgressKeyRef.current !== routeProgressKey) {
			setUnappraisedOnly(false);
		}
		prevRouteProgressKeyRef.current = routeProgressKey;
	}, [routeProgressKey]);
	useEffect(() => {
		// Activate only when the param is explicitly '1'.
		if (String(params?.unappraisedOnly || '') === '1') {
			setUnappraisedOnly(true);
			setMissingOnlyFilter(false);
			// Immediately clear the param so a back-navigation or re-mount
			// doesn't re-trigger the filter.
			try { router.setParams({ unappraisedOnly: '' } as any); } catch {}
		}
	}, [params?.unappraisedOnly]);
	const exitUnappraisedMode = useCallback(() => {
		setUnappraisedOnly(false);
		try { router.setParams({ unappraisedOnly: '' } as any); } catch {}
	}, [router]);
	// Local-first: re-render whenever an overlay patch is applied so any
	// computed values (filter, header counter, list cards) stay reactive.
	const [overlayTick, setOverlayTick] = useState(0);
	useEffect(() => subscribeOverlay(() => setOverlayTick((t) => t + 1)), []);
	const initialOwnedItemsParam = useMemo(() => parseCountParam(params?.initialOwnedItems), [params?.initialOwnedItems]);
	const initialTotalItemsParam = useMemo(() => parseCountParam(params?.initialTotalItems), [params?.initialTotalItems]);
	const initialCopiesCountParam = useMemo(() => parseCountParam(params?.initialCopiesCount), [params?.initialCopiesCount]);
	const resolvedActorId = useMemo(() => actorId || user?.actorId || null, [actorId, user?.actorId]);
	const { contentTopInset, menuCollapsedVisualHeight, screenHeight } = useTabLayer();

	// Local-first inventory view: single source of truth for the whole screen.
	// Hydration happens once per scope (per collectionId+userCollectionId pair),
	// optimistic mutations are queued by the store and the sync worker handles
	// the server round-trip out-of-band. The screen NEVER re-fetches in
	// reaction to its own writes, eliminating the rebote that produced lost
	// taps and the blue refresh flash.
	const inventoryView = useInventoryCollection(
		collectionId || null,
		userCollectionId || null,
		resolvedActorId,
	);
	const collection = inventoryView.collection;
	const userCollectionSnapshot = inventoryView.userCollectionSnapshot;
	const items = inventoryView.items;
	const userItemsMap = inventoryView.copiesByItemId;
	const ownedItemIds = inventoryView.ownedItemIds;
	const wishlistItemIds = inventoryView.wishlistItemIds;
	const newItemIds = inventoryView.newItemIds;
	// Revision tick: bumps on every optimistic mutation or hydration, used
	// as FlatList `extraData` and as a dependency in downstream memos so
	// per-item badges and counters re-render synchronously when any copy is
	// added, activated, updated or removed.
	const inventoryRevision = inventoryView.revision;
	// `loading` is only true on the initial cold-start hydration. Subsequent
	// refreshes happen silently so the UI never goes back to a spinner state.
	const loading = inventoryView.status === 'loading' && inventoryView.items.length === 0;
	const [transientError, setTransientError] = useState<string | null>(null);
	const error = transientError || inventoryView.error;
	const setError = setTransientError;
	const [transitioningItemIds, setTransitioningItemIds] = useState<Set<string>>(new Set());
	const { viewMode, setViewMode } = useCollectionItemsViewMode();
	const [inspectorVisible, setInspectorVisible] = useState(false);
	const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
	const [inspectorItem, setInspectorItem] = useState<any | null>(null);
	const [inspectorStatus, setInspectorStatus] = useState<string | undefined>(undefined);
	const [inspectorCopies, setInspectorCopies] = useState<DisplayItem[]>([]);
	const [inspectorCopyId, setInspectorCopyId] = useState<string | null>(null);
	const [inspectorHydrating, setInspectorHydrating] = useState(false);
	const [starCollectionStep, setStarCollectionStep] = useState<'acquisition' | 'selection'>('acquisition');
	const [starCollectionAcquisitionType, setStarCollectionAcquisitionType] = useState<string>('Purchase');
	const [starCollectionPricePaidText, setStarCollectionPricePaidText] = useState('');
	const [starCollectionSelectedItemIds, setStarCollectionSelectedItemIds] = useState<Set<string>>(new Set());
	const [isFinalizingStarCollection, setIsFinalizingStarCollection] = useState(false);
	const [starCollectionError, setStarCollectionError] = useState<string | null>(null);
	const [missingOnlyFilter, setMissingOnlyFilter] = useState(false);
	const progressPulseAnim = useRef(new Animated.Value(0)).current;
	// Single Animated.Value drives the bar width AND the integer counter, so
	// the fill renders at native-Animated cadence (smooth, sub-pixel) instead
	// of forcing per-frame React state updates that produce the "stepped" feel.
	const progressBarAnim = useRef(new Animated.Value(0)).current;
	const progressAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
	const flatListRef = useRef<FlatList<any> | null>(null);
	const inspectorHydrationSeqRef = useRef(0);
	const checklistScrollingRef = useRef(false);
	const checklistScrollReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	// ── Pinch-tap suppression (anti-ghost-tap shield) ──────────────────────
	// Industry-standard defense against false positives when the user starts
	// a two-finger pinch-zoom gesture on top of tappable rows:
	//
	//  1. `pinchActiveRef` flips true the moment the PinchGestureHandler
	//     observes 2+ pointers (BEGAN or ACTIVE with numberOfPointers >= 2)
	//     and stays true until END.
	//  2. `tapsSuppressedUntilRef` adds a post-gesture cooldown so the lingering
	//     touch lift events from the second finger cannot fire onPress on a
	//     just-revealed cell after the view mode swaps.
	//  3. Every tap/long-press callback in this screen checks both refs and
	//     swallows the event when either is set.
	//
	// This is the same pattern used by Photos/Instagram/Pinterest-class apps:
	// observe pointer count at the gesture handler, expose a shared ref, and
	// gate downstream taps on it. We deliberately do NOT rely on React state
	// for the shield — state propagation is too slow for the 50–80ms window
	// between finger-down and the synthesized onPress.
	//
	// IMPORTANT — single-source-of-truth shield: we use ONLY a timestamp ref.
	// Previously we had a separate `pinchActiveRef` boolean that flipped true
	// on `numberOfPointers >= 2` but was reset only inside the gesture state
	// callback (END/CANCELLED/FAILED). When react-native-gesture-handler
	// coalesces or drops the END event (happens routinely after a fast
	// two-finger lift, or when the pinch is interrupted by a system overlay),
	// the boolean stays stuck `true` forever and EVERY subsequent single-tap
	// is silently swallowed — including legitimate NEW-copy activations.
	// The timestamp shield is self-healing: it auto-expires after the
	// cooldown window, no matter what the gesture handler dispatches.
	const tapsSuppressedUntilRef = useRef(0);
	// Tracks whether the CURRENT gesture sequence has actually seen 2+
	// pointers. We only arm the post-gesture cooldown if it did — otherwise
	// every single-finger tap that triggers FAILED/CANCELLED on the pinch
	// handler (which is normal: one finger never satisfies a pinch) would
	// arm 350ms of suppression and reject the very next legitimate tap
	// (e.g. NEW activation). Self-resets on END/CANCELLED/FAILED.
	const pinchHadMultiTouchRef = useRef(false);
	const POST_PINCH_TAP_COOLDOWN_MS = 350;
	const shieldTaps = useCallback(() => {
		tapsSuppressedUntilRef.current = Date.now() + POST_PINCH_TAP_COOLDOWN_MS;
	}, []);
	const shouldRejectTap = useCallback(() => {
		return Date.now() < tapsSuppressedUntilRef.current;
	}, []);
	const shouldFocusNewOnOpenRef = useRef(String(params?.focusNew || '') === '1');
	// Tracks the routeProgressKey for which we have already auto-scrolled to
	// the first NEW item, so we do it exactly once per opened collection.
	const autoFocusedKeyRef = useRef<string>('');
	const starCollectionInitKeyRef = useRef('');
	const density = ui.isLg ? 'md' : ui.density;
	const isXs = ui.isXs;
	const isSm = ui.isSm;
	const checklistColumns = ui.checklistColumns;
	const cardColumns = ui.cardColumns;
	const injectedTopInset = useMemo(
		() => getGlobalTabPreContentInset(contentTopInset, screenHeight),
		[contentTopInset, screenHeight],
	);
	const listHeaderSpacer = useMemo(() => <View style={{ height: injectedTopInset }} />, [injectedTopInset]);
	const listFooterSpacer = useMemo(() => <View style={{ height: menuCollapsedVisualHeight }} />, [menuCollapsedVisualHeight]);
	const sortedItems = useMemo(() => sortItemsForDisplay(items), [items]);
	const collectionItemsWelcome = useTabWelcomeContent('CollectionItems');
	const headerOwnerId = 'Tab:CollectionItems';
	const resolvedCollectionTitle = useMemo(
		() => String(collectionName || collection?.name || '').trim() || 'menu.items.CollectionItems',
		[collection?.name, collectionName],
	);
	// Seeded counters (route params) are used ONLY while the local load is in
	// flight, so the header doesn't blink to 0/0 between navigation and the
	// first response. Once we have local data, live state ALWAYS wins —
	// otherwise optimistic adds/removes (item starred, copy added, item
	// returned to mercado, etc.) would not propagate to the header counter.
	const useSeededProgress = inventoryView.status !== 'ready';
	// Container ownership: when the user has the user_collection record (the
	// physical album/binder/box that holds the items), it counts as +1 in
	// both `total` and `owned` so the header reflects the real "things to
	// collect" universe and the missing math stays coherent.
	const hasContainer = useMemo(
		() => Boolean(userCollectionSnapshot?.Id || userCollectionId),
		[userCollectionId, userCollectionSnapshot?.Id],
	);
	// Container double-count guard:
	// Some collections expose the album/binder as a real inventory item in
	// `getCollectionItemsWithUserData`. In that case `ownedItemIds` already
	// contains it AND `sortedItems.length` already includes it, so adding
	// `containerBonus` on top inflates both totals by +1 (visible as
	// 246/257 missing=11 when reality is 245/257 missing=12).
	// We only apply the bonus when the live items array does NOT already
	// include the container, i.e. when its length matches the catalog total
	// without the container.
	const liveAlreadyIncludesContainer = useMemo(() => {
		if (!hasContainer) return false;
		const catalogTotal = Number(collection?.totalItems ?? collection?.totalItemsCount ?? 0);
		if (!Number.isFinite(catalogTotal) || catalogTotal <= 0) return false;
		// If the live items array has more entries than the catalog total
		// (which excludes the album), the album is in the live array.
		return sortedItems.length > catalogTotal;
	}, [collection?.totalItems, collection?.totalItemsCount, hasContainer, sortedItems.length]);
	const containerBonus = hasContainer && !liveAlreadyIncludesContainer ? 1 : 0;
	const totalItemsForProgress = useMemo(() => {
		if (!useSeededProgress) {
			const fromCollection = Number(collection?.totalItems ?? collection?.totalItemsCount ?? 0);
			if (Number.isFinite(fromCollection) && fromCollection > 0) return fromCollection + containerBonus;
			if (sortedItems.length > 0) return sortedItems.length + containerBonus;
		}
		if (initialTotalItemsParam !== null) return initialTotalItemsParam + containerBonus;
		return 0;
	}, [collection?.totalItems, collection?.totalItemsCount, containerBonus, initialTotalItemsParam, sortedItems.length, useSeededProgress]);
	const ownedItemsForProgress = useMemo(() => {
		if (!useSeededProgress) {
			const live = ownedItemIds.size + containerBonus;
			return Math.min(live, totalItemsForProgress || live);
		}
		if (initialOwnedItemsParam !== null) {
			const seeded = initialOwnedItemsParam + containerBonus;
			return Math.min(seeded, totalItemsForProgress || seeded);
		}
		return 0;
	}, [containerBonus, initialOwnedItemsParam, ownedItemIds.size, totalItemsForProgress, useSeededProgress]);
	// "Copies" in the header is the count of EXTRA copies (duplicates),
	// i.e. total copies across all items minus the unique items that
	// account for the first copy. This matches the user's expectation that
	// the third counter represents only the repeated ones, not every copy.
	const copiesForProgress = useMemo(() => {
		if (!useSeededProgress) {
			let totalCopies = 0;
			let itemsWithCopies = 0;
			for (const copies of userItemsMap.values()) {
				const n = Array.isArray(copies) ? copies.length : 0;
				if (n > 0) {
					totalCopies += n;
					itemsWithCopies += 1;
				}
			}
			return Math.max(0, totalCopies - itemsWithCopies);
		}
		if (initialCopiesCountParam !== null) {
			// Seeded params already pass the duplicates count from the source
			// list (Library), so we trust them as-is during the brief loading
			// window before live state takes over.
			return Math.max(0, initialCopiesCountParam);
		}
		return 0;
	}, [initialCopiesCountParam, useSeededProgress, userItemsMap]);
	const completionPercent = useMemo(() => {
		if (totalItemsForProgress <= 0) return 0;
		return clampPercent((ownedItemsForProgress / totalItemsForProgress) * 100);
	}, [ownedItemsForProgress, totalItemsForProgress]);
	const missingItemsForProgress = useMemo(() => {
		// Source of truth: when the user activates the "missing only" filter,
		// the list renders `sortedItems.filter(s => !ownedItemIds.has(s.id))`.
		// The header counter MUST equal that filtered list length exactly,
		// otherwise the user sees N items but the badge says M ≠ N.
		// Aggregated math (`total - owned`) can drift from the list count
		// whenever `ownedItemIds` contains entries that are not in
		// `sortedItems` (stale ownership, items removed from catalog, the
		// album item counted twice, etc.), so we always count from the same
		// data the list iterates over.
		if (!useSeededProgress) {
			let missing = 0;
			for (const entry of sortedItems) {
				const id = String((entry as any)?.id || '');
				if (!ownedItemIds.has(id)) missing += 1;
			}
			return missing;
		}
		return Math.max(0, totalItemsForProgress - ownedItemsForProgress);
	}, [ownedItemIds, ownedItemsForProgress, sortedItems, totalItemsForProgress, useSeededProgress]);
	// Count of owned items in this collection that still lack a current
	// estimated value. Reactive to overlay patches via `overlayTick`.
	const unappraisedCountForHeader = useMemo(() => {
		let count = 0;
		for (const itemId of ownedItemIds) {
			const copies = userItemsMap.get(itemId);
			const preferred = Array.isArray(copies) && copies.length > 0 ? copies[0] : null;
			const merged: any = preferred
				? mergeWithOverlay('user_item', String((preferred as any)?.id || ''), preferred)
				: null;
			const v = Number(merged?.currentEstimatedValue ?? merged?.CurrentEstimatedValue ?? 0);
			if (!Number.isFinite(v) || v <= 0) count += 1;
		}
		return count;
	}, [ownedItemIds, userItemsMap, overlayTick]);
	const [displayOwnedForProgress, setDisplayOwnedForProgress] = useState(0);
	const [displayPercentForProgress, setDisplayPercentForProgress] = useState(0);
	const missingCounterAnim = useRef(new Animated.Value(0)).current;
	const progressDisplayRef = useRef({
		owned: displayOwnedForProgress,
		percent: displayPercentForProgress,
	});

	const triggerCompletionPulse = useCallback(() => {
		progressPulseAnim.setValue(0);
		Animated.sequence([
			// Small "saltito": quick rise + slow fade so the bar feels like it
			// declares completion without flashing or feeling abrupt.
			Animated.timing(progressPulseAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
			Animated.timing(progressPulseAnim, { toValue: 0, duration: 700, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
		]).start();
	}, [progressPulseAnim]);

	useEffect(() => {
		if (progressAnimationRef.current) {
			progressAnimationRef.current.stop();
			progressAnimationRef.current = null;
		}
		setDisplayOwnedForProgress(0);
		setDisplayPercentForProgress(0);
		progressBarAnim.setValue(0);
		progressPulseAnim.setValue(0);
	}, [progressBarAnim, progressPulseAnim, routeProgressKey]);

	useEffect(() => {
		progressDisplayRef.current = {
			owned: displayOwnedForProgress,
			percent: displayPercentForProgress,
		};
	}, [displayOwnedForProgress, displayPercentForProgress]);

	useEffect(() => {
		const fromOwned = progressDisplayRef.current.owned;
		const fromPercent = progressDisplayRef.current.percent;
		const toOwned = ownedItemsForProgress;
		const shouldHoldWhileLoading = loading && totalItemsForProgress <= 0;
		const targetOwned = shouldHoldWhileLoading ? fromOwned : toOwned;
		const targetPercent = shouldHoldWhileLoading ? fromPercent : completionPercent;

		if (Math.abs(fromPercent - targetPercent) < 0.01 && fromOwned === targetOwned) {
			return;
		}

		if (progressAnimationRef.current) {
			progressAnimationRef.current.stop();
			progressAnimationRef.current = null;
		}

		// Integer counter is the SOURCE OF TRUTH for the user: it must reflect
		// what they own right now, with zero perceptible delay between tap and
		// number change. Snap it immediately to the target; only the visual
		// progress bar keeps the smooth fill animation underneath.
		setDisplayOwnedForProgress(targetOwned);

		// Pace scaled by the magnitude of the percent jump so a small +1 fills
		// quickly and a full collection seed (0 → N) reads as a deliberate climb.
		const percentDelta = Math.abs(targetPercent - fromPercent);
		const PER_PERCENT_MS = 14;
		const duration = percentDelta > 0
			? Math.max(320, Math.min(1400, percentDelta * PER_PERCENT_MS))
			: PROGRESS_REVEAL_BASE_MS;

		let lastPercentInt = Math.round(fromPercent);
		const listenerId = progressBarAnim.addListener(({ value }) => {
			const nextPercentInt = Math.round(value);
			if (nextPercentInt !== lastPercentInt) {
				lastPercentInt = nextPercentInt;
				setDisplayPercentForProgress(value);
			}
		});

		progressBarAnim.setValue(fromPercent);
		const anim = Animated.timing(progressBarAnim, {
			toValue: targetPercent,
			duration,
			easing: Easing.out(Easing.cubic),
			useNativeDriver: false,
		});
		progressAnimationRef.current = anim;
		anim.start(({ finished }) => {
			progressBarAnim.removeListener(listenerId);
			progressAnimationRef.current = null;
			if (!finished) return;
			setDisplayPercentForProgress(targetPercent);
			if (targetPercent >= 99.5) triggerCompletionPulse();
		});

		return () => {
			progressBarAnim.removeListener(listenerId);
			if (progressAnimationRef.current) {
				progressAnimationRef.current.stop();
				progressAnimationRef.current = null;
			}
		};
	}, [completionPercent, loading, ownedItemsForProgress, progressBarAnim, totalItemsForProgress, triggerCompletionPulse]);

	useEffect(() => {
		return () => {
			if (progressAnimationRef.current) {
				progressAnimationRef.current.stop();
				progressAnimationRef.current = null;
			}
		};
	}, []);

	const canUseChecklist =
		collection?.numberingType === 'NUMBERED' || collection?.numberingType === 'ALPHANUMERIC';
	const hasResolvedCollectionSetupState = !loading && inventoryView.status === 'ready';
	// Auto-exit the unappraised filter when nothing is left to appraise.
	// Important: only consider data once the collection has been resolved,
	// otherwise the initial render (ownedItemIds is empty before load) would
	// trigger an immediate false exit and the user would have to tap again.
	useEffect(() => {
		if (!hasResolvedCollectionSetupState) return;
		if (unappraisedOnly && unappraisedCountForHeader === 0) {
			exitUnappraisedMode();
		}
	}, [hasResolvedCollectionSetupState, unappraisedOnly, unappraisedCountForHeader, exitUnappraisedMode]);
	const isCollectionAcquisitionTypeUnset = useMemo(() => {
		const raw = String(userCollectionSnapshot?.AcquisitionType || '').trim();
		return !raw || raw === 'None';
	}, [userCollectionSnapshot]);
	const shouldRenderStarCollection = useMemo(
		() => (
			hasResolvedCollectionSetupState
			&& Boolean(userCollectionId)
			&& Boolean(userCollectionSnapshot)
			&& (isCollectionAcquisitionTypeUnset || isFinalizingStarCollection || Boolean(starCollectionError))
		),
		[
			hasResolvedCollectionSetupState,
			isCollectionAcquisitionTypeUnset,
			isFinalizingStarCollection,
			starCollectionError,
			userCollectionId,
			userCollectionSnapshot,
		],
	);
	const isStarCollectionIntroVisible = shouldRenderStarCollection && starCollectionStep === 'acquisition';
	const isStarCollectionSelectionActive = shouldRenderStarCollection && starCollectionStep === 'selection';
	const starCollectionRequiresPricePaid = useMemo(
		() => PRICE_REQUIRED_ACQUISITIONS.has(String(starCollectionAcquisitionType || '').trim()),
		[starCollectionAcquisitionType],
	);
	const normalizedStarCollectionPricePaid = useMemo(() => {
		const parsed = Number(String(starCollectionPricePaidText || '').replace(',', '.').trim());
		return Number.isFinite(parsed) ? parsed : NaN;
	}, [starCollectionPricePaidText]);

	useEffect(() => {
		setMissingOnlyFilter(false);
	}, [routeProgressKey]);

	useEffect(() => {
		if (!shouldRenderStarCollection) {
			starCollectionInitKeyRef.current = '';
			setStarCollectionError(null);
			return;
		}

		const initKey = `${routeProgressKey}::${String(userCollectionSnapshot?.Id || userCollectionId || '')}`;
		if (starCollectionInitKeyRef.current === initKey) return;

		starCollectionInitKeyRef.current = initKey;
		setStarCollectionStep('acquisition');
		setStarCollectionAcquisitionType('Purchase');
		setStarCollectionPricePaidText('');
		setStarCollectionSelectedItemIds(new Set(ownedItemIds));
		setStarCollectionError(null);
	}, [ownedItemIds, routeProgressKey, shouldRenderStarCollection, userCollectionId, userCollectionSnapshot]);

	useEffect(() => {
		Animated.spring(missingCounterAnim, {
			toValue: missingOnlyFilter ? 1 : 0,
			mass: 0.72,
			damping: 14,
			stiffness: 180,
			useNativeDriver: true,
		}).start();
	}, [missingCounterAnim, missingOnlyFilter]);

	const handleToggleStarCollectionSelection = useCallback((itemId: string) => {
		if (!itemId) return;
		setStarCollectionError(null);
		setStarCollectionSelectedItemIds((prev) => {
			const next = new Set(prev);
			if (next.has(itemId)) next.delete(itemId);
			else next.add(itemId);
			return next;
		});
	}, []);

	const handleContinueStarCollection = useCallback(() => {
		if (!String(starCollectionAcquisitionType || '').trim()) {
			setStarCollectionError(t('inspectorMisc.starCollectionAcquisitionRequiredError'));
			return;
		}
		if (
			starCollectionRequiresPricePaid &&
			(!Number.isFinite(normalizedStarCollectionPricePaid) || normalizedStarCollectionPricePaid <= 0)
		) {
			setStarCollectionError(t('inspectorMisc.starCollectionPriceRequiredError'));
			return;
		}
		setStarCollectionError(null);
		setStarCollectionStep('selection');
		setViewMode('checklist');
	}, [normalizedStarCollectionPricePaid, setViewMode, starCollectionAcquisitionType, starCollectionRequiresPricePaid, t]);

	const handleFinalizeStarCollection = useCallback(async () => {
		if (isFinalizingStarCollection || !userCollectionId || !resolvedActorId || !collectionId) return;
		if (!String(starCollectionAcquisitionType || '').trim()) {
			setStarCollectionError(t('inspectorMisc.starCollectionAcquisitionRequiredError'));
			return;
		}
		if (
			starCollectionRequiresPricePaid &&
			(!Number.isFinite(normalizedStarCollectionPricePaid) || normalizedStarCollectionPricePaid <= 0)
		) {
			setStarCollectionError(t('inspectorMisc.starCollectionPriceRequiredError'));
			return;
		}

		setIsFinalizingStarCollection(true);
		setStarCollectionError(null);
		try {
			const selectedItemIds = Array.from(starCollectionSelectedItemIds.values());
			const payload: Record<string, unknown> = {
				AcquisitionType: starCollectionAcquisitionType,
			};
			if (starCollectionRequiresPricePaid && Number.isFinite(normalizedStarCollectionPricePaid)) {
				payload.PricePaid = normalizedStarCollectionPricePaid;
			}

			await inventoryApi.updateUserCollection(String(userCollectionId), payload as any);
			if (selectedItemIds.length > 0) {
				await inventoryApi.addItemsToInventoryBatch(
					selectedItemIds.map((itemId) => ({
						itemId,
						userCollectionId: String(userCollectionId),
						count: 1,
						status: 'Active' as const,
						acquisitionType: 'BundledWithCollection' as const,
						currency: preferredCurrency,
					})),
				);
			}

			const freshCollection = await inventoryApi.getUserCollectionById(String(userCollectionId));
			if (Boolean((freshCollection as any)?.valueSummary?.canDistribute)) {
				await inventoryApi.distributeBundlePricePaid(String(userCollectionId), false);
			}
			await inventoryApi.updateUserCollection(String(userCollectionId), { Status: 'Active' } as any);

			// Star Collection finalize touches multiple aggregates server-side
			// (user_collection acquisition + bulk inventory adds + bundle price
			// distribution). A single forced re-hydration reconciles everything.
			await refreshFromServer();
			setViewMode('list');
			setStarCollectionSelectedItemIds(new Set());
			setStarCollectionStep('acquisition');
			setStarCollectionError(null);
		} catch (err) {
			setStarCollectionError(err instanceof Error ? err.message : t('inspectorMisc.starCollectionFinalizeFailed'));
		} finally {
			setIsFinalizingStarCollection(false);
		}
	}, [
		collectionId,
		isFinalizingStarCollection,
		normalizedStarCollectionPricePaid,
		resolvedActorId,
		setViewMode,
		starCollectionAcquisitionType,
		starCollectionRequiresPricePaid,
		starCollectionSelectedItemIds,
		t,
		userCollectionId,
	]);

	const collectionHeaderOverlay = useMemo(() => (
		<View style={styles.collectionHeaderOverlayRoot}>
			<CollectorLayerHeader
				title={resolvedCollectionTitle}
				header={{}}
			/>
			<View style={styles.collectionHeaderProgressRow}>
				<View style={styles.collectionHeaderTrackShell}>
					<Animated.View
						style={[
							styles.collectionHeaderProgressTrack,
							{
								backgroundColor: palette.uiProgressTrack,
								transform: [{
									scaleY: progressPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }),
								}],
							},
						]}
					>
						<Animated.View
							style={[
								styles.collectionHeaderProgressFill,
								{
									width: progressBarAnim.interpolate({
										inputRange: [0, 100],
										outputRange: ['0%', '100%'],
										extrapolate: 'clamp',
									}),
									overflow: 'hidden',
								},
							]}
						>
							<LinearGradient
								colors={[palette.uiProgressEnd, palette.uiProgressStart]}
								start={{ x: 0, y: 0 }}
								end={{ x: 1, y: 0 }}
								style={StyleSheet.absoluteFillObject}
							/>
							<Animated.View
								pointerEvents="none"
								style={[
									StyleSheet.absoluteFillObject,
									{
										backgroundColor: palette.ivoryWhite,
										opacity: progressPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
									},
								]}
							/>
						</Animated.View>
					</Animated.View>
					<Animated.View
						pointerEvents="none"
						style={[
							styles.collectionHeaderProgressPulse,
							{
								backgroundColor: palette.uiBadgeAccentText,
								opacity: progressPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.22] }),
							},
						]}
					/>
				</View>
				<Pressable
					style={styles.collectionHeaderMetaPressable}
					onPress={() => {
						if (unappraisedOnly) {
							exitUnappraisedMode();
							return;
						}
						if (!totalItemsForProgress) return;
						setMissingOnlyFilter((prev) => !prev);
					}}
				>
					<View style={styles.collectionHeaderMetaSlot}>
						{unappraisedOnly ? (
							<View style={styles.collectionHeaderMissingWrap}>
								<ThemedText style={[styles.collectionHeaderMissingOnlyText, { color: palette.pastelGold }]}>
									{unappraisedCountForHeader}
								</ThemedText>
							</View>
						) : (
							<>
								<Animated.View
									pointerEvents="none"
									style={[
										styles.collectionHeaderMetaRow,
										{
											opacity: missingCounterAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
											transform: [{ scaleX: missingCounterAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.74] }) }],
										},
									]}
								>
									<ThemedText style={[styles.collectionHeaderOwnedText, { color: palette.uiBadgeAccentText }]}>
										{displayOwnedForProgress}
									</ThemedText>
									<ThemedText style={[styles.collectionHeaderMetaText, { color: palette.ivoryWhite }]}>
										/{totalItemsForProgress}
									</ThemedText>
									{copiesForProgress > 0 ? (
										<ThemedText style={[styles.collectionHeaderCopiesText, { color: palette.collectorTextMeta }]}>
											/{copiesForProgress}
										</ThemedText>
									) : null}
								</Animated.View>
								<Animated.View
									pointerEvents="none"
									style={[
										styles.collectionHeaderMissingWrap,
										{ opacity: missingCounterAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
									]}
								>
									<ThemedText style={[styles.collectionHeaderMissingOnlyText, { color: palette.collectorTextMeta }]}>
										{missingItemsForProgress}
									</ThemedText>
								</Animated.View>
							</>
						)}
					</View>
				</Pressable>
			</View>
		</View>
		), [copiesForProgress, displayOwnedForProgress, exitUnappraisedMode, missingCounterAnim, missingItemsForProgress, palette.collectorTextMeta, palette.ivoryWhite, palette.pastelGold, palette.uiBadgeAccentText, palette.uiProgressEnd, palette.uiProgressStart, palette.uiProgressTrack, progressBarAnim, progressPulseAnim, resolvedCollectionTitle, totalItemsForProgress, unappraisedCountForHeader, unappraisedOnly]);

	// Mount the overlay as soon as we have something to render (we always do
	// — title comes from route params instantly). Counters and progress bar
	// start at 0 and animate into their resolved values once the inventory
	// view is ready. This avoids the previous "double mount" flicker where
	// the default header rendered first and was then replaced by the
	// overlay only after `hasResolvedCollectionSetupState` flipped to true.
	const headerOverlayReady = true;
	useHeaderOverlay({
		ownerId: headerOwnerId,
		content: headerOverlayReady ? collectionHeaderOverlay : null,
		priority: 10,
	});
	const { onPinchStateChange: rawOnPinchStateChange } = usePinchViewMode({
		currentMode: viewMode,
		setMode: setViewMode,
		allowedModes: canUseChecklist ? ['card', 'list', 'checklist'] : ['card', 'list'],
		isScrollBlockedRef: checklistScrollingRef,
	});
	// Block pinch mode-switch while the list is scrolling (prevents accidental
	// mode changes on two-finger scroll in any view mode, not just checklist).
	// We also use this same lifecycle to drive the ghost-tap shield: the
	// moment we see 2 pointers, taps are suppressed; on END a short cooldown
	// keeps them suppressed until the residual touch-up events fully clear.
	const onPinchStateChange = useCallback(
		(event: { nativeEvent?: Record<string, unknown> }) => {
			const nev = event.nativeEvent || {};
			const st = nev.state as number | undefined;
			const pointers = Number(nev.numberOfPointers || 0);

			// Pointer-count gate: any time we see 2+ fingers in this region we
			// refresh the shield window so taps stay suppressed both during
			// the gesture and through the residual touch-up. Also remember
			// that this sequence escalated to multi-touch so we know whether
			// to honor the post-gesture cooldown on END below.
			if (pointers >= 2) {
				pinchHadMultiTouchRef.current = true;
				shieldTaps();
			}

			if (
				st === GestureState.END ||
				st === GestureState.CANCELLED ||
				st === GestureState.FAILED
			) {
				// Only hold the post-gesture cooldown if this sequence ever
				// had 2+ fingers. A single-finger tap that just happens to
				// flow through this handler (FAILED is the normal terminal
				// state for a 1-pointer touch on a pinch handler) must NOT
				// arm the shield, otherwise the very next tap is silently
				// swallowed.
				if (pinchHadMultiTouchRef.current) {
					shieldTaps();
				}
				pinchHadMultiTouchRef.current = false;
			}

			if (checklistScrollingRef.current) return;
			rawOnPinchStateChange(event as Parameters<typeof rawOnPinchStateChange>[0]);
		},
		[rawOnPinchStateChange, shieldTaps],
	);

	// Continuous pointer tracking: onHandlerStateChange may not fire when the
	// user simply rests two fingers without crossing the scale threshold. The
	// gesture-event stream gives us live pointer counts so we can shield taps
	// even on a "soft" two-finger touchdown that never escalates to a pinch.
	const onPinchGestureEvent = useCallback(
		(event: { nativeEvent?: Record<string, unknown> }) => {
			const pointers = Number(event.nativeEvent?.numberOfPointers || 0);
			if (pointers >= 2) {
				pinchHadMultiTouchRef.current = true;
				shieldTaps();
			}
		},
		[shieldTaps],
	);

	useEffect(() => {
		if (!canUseChecklist && viewMode === 'checklist') {
			setViewMode('list');
		}
	}, [canUseChecklist, setViewMode, viewMode]);

	const itemIdFromAny = useCallback((item: any) => String(item?.id || ''), []);

	// Local-first refresh helper: triggers a forced re-hydration of the
	// current scope. Only used by explicit user actions (Star Collection
	// finalize) or programmatic exits — never reactively in response to
	// our own writes.
	const refreshFromServer = useCallback(() => inventoryView.refresh(), [inventoryView]);

	useEffect(() => {
		if (!isFocused || loading || !sortedItems.length) return;

		// Two triggers, mutually exclusive:
		//   (1) Explicit deep-link with ?focusNew=1 (one-shot ref).
		//   (2) Auto-focus when the collection has any NEW item and we have
		//       not already auto-focused this scope (per routeProgressKey).
		const hasNew = newItemIds.size > 0;
		const explicit = shouldFocusNewOnOpenRef.current;
		const autoEligible = hasNew && autoFocusedKeyRef.current !== routeProgressKey;
		if (!explicit && !autoEligible) return;

		const firstNewIndex = sortedItems.findIndex((entry) => newItemIds.has(itemIdFromAny(entry)));
		if (explicit) shouldFocusNewOnOpenRef.current = false;
		if (autoEligible) autoFocusedKeyRef.current = routeProgressKey;

		if (firstNewIndex < 0) return;

		requestAnimationFrame(() => {
			flatListRef.current?.scrollToIndex({
				index: firstNewIndex,
				animated: true,
				viewPosition: 0.25,
			});
		});
	}, [isFocused, itemIdFromAny, loading, newItemIds, routeProgressKey, sortedItems]);

	const inspectorItemId = inspectorItem
		? String(inspectorItem.id || '')
		: '';
	const inspectorOwned = inspectorItemId ? ownedItemIds.has(inspectorItemId) : false;
	const inspectorWishlist = inspectorItemId ? wishlistItemIds.has(inspectorItemId) : false;
	const inspectorNumber = inspectorItem?.number;
	const inspectorCollectionLabel = inspectorItem?.collectionName || collectionName;

	// In the local-first store architecture, the inventory store is the
	// single source of truth: `userItemsMap` already contains the authoritative
	// copy list for every item. There is no separate inspector refetch path;
	// `handleOpenInspector` just reads from the live view below.
	const hydrateInspectorCopies = useCallback(async (_itemId: string) => {
		setInspectorHydrating(false);
	}, []);

	const handleOpenInspector = useCallback((item: any, origin: { x: number; y: number }) => {
		// Ghost-tap shield: long-press routed here must not fire mid-pinch.
		if (shouldRejectTap()) return;
		const itemId = String(item.id || '');
		const copies = userItemsMap.get(itemId) || [];
		setInspectorItem(item);
		setInspectorOrigin(origin);
		setInspectorStatus(wishlistItemIds.has(itemId) ? 'InWishlist' : undefined);
		setInspectorCopies(copies);
		// Pass null so the inspector defaults to its internal oldest-first
		// ordering (resolvedCopies[0]); passing copies[0]?.id here is wrong
		// because `copies` is the unsorted userItemsMap bucket and would
		// open the inspector on a non-oldest copy.
		setInspectorCopyId(null);
		setInspectorVisible(true);
		setInspectorHydrating(false);
	}, [shouldRejectTap, userItemsMap, wishlistItemIds]);

	const handleChecklistLongPress = useCallback((item: any, origin: { x: number; y: number }) => {
		if (checklistScrollingRef.current) return;
		if (shouldRejectTap()) return;
		handleOpenInspector(item, origin);
	}, [handleOpenInspector, shouldRejectTap]);

	const getVisualCopiesCount = (itemId: string): number => {
		const rawCopies = (userItemsMap.get(itemId) || []).length;
		return ownedItemIds.has(itemId) ? Math.max(1, rawCopies) : rawCopies;
	};

	// Returns the preferred copy merged with any pending local overlay so the
	// card reflects user edits instantly, before the outbox confirms remote save.
	const getPrimaryCopy = (itemId: string): DisplayItem | undefined => {
		const copies = userItemsMap.get(itemId) || [];
		if (!copies.length) return undefined;
		const preferred = copies.find((c) => c.Status !== 'InWishlist') || copies[0];
		return mergeWithOverlay('user_item', String(preferred?.Id || ''), preferred);
	};

	const getPrimaryCondition = (itemId: string): string | undefined => {
		return getPrimaryCopy(itemId)?.Condition;
	};

	const getPrimaryNickname = (itemId: string): string | undefined => {
		const value = getPrimaryCopy(itemId)?.Nickname;
		return value ? String(value) : undefined;
	};

	const openItemVersionsPanel = useCallback((item: any) => {
		const itemId = String(item?.id || '').trim();
		if (!itemId) return;
		router.push({
			pathname: '/Variants',
			params: {
				itemId,
				itemName: String(item?.name || '').trim(),
				itemNumber: String(item?.number ?? '').trim(),
				collectionName: String(item?.collectionName || collectionName || '').trim(),
				tagName: String(item?.tagName || item?.collectionTagName || '').trim(),
				publisherName: String(item?.publisherName || '').trim(),
				itemYear: String(item?.year ?? item?.collection?.year ?? '').trim(),
				collectionId: String(collectionId || '').trim(),
				userCollectionId: String(userCollectionId || '').trim(),
				versionsCount: String(Math.max(1, Number(item?.variantsCount ?? 1) || 1)),
			},
		} as any);
	}, [collectionId, collectionName, router, userCollectionId]);

	const renderListRow = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const stagedInStarCollection = isStarCollectionSelectionActive && starCollectionSelectedItemIds.has(itemId);
		const owned = ownedItemIds.has(itemId) || stagedInStarCollection;
		const wishlist = wishlistItemIds.has(itemId);
		const copiesCount = stagedInStarCollection ? Math.max(1, getVisualCopiesCount(itemId)) : getVisualCopiesCount(itemId);
		const isTransitioning = transitioningItemIds.has(itemId);
		const itemCollectionName = item.collectionName;
		return (
			<ItemList
				id={itemId}
				name={item.name || `Item ${item.number || ''}`}
				number={item.number}
				imageUrl={item.imageUrl}
				collectionName={itemCollectionName}
				manufacturer={item.publisherName}
				year={item.year ?? item.collection?.year}
				condition={getPrimaryCondition(itemId)}
				nickname={getPrimaryNickname(itemId)}
				rarity={item.rarity}
				userStatus={owned ? (copiesCount > 1 ? 'MULTIPLE' : 'OWNED') : wishlist ? 'WISHLISTED' : 'NONE'}
				userCopies={copiesCount}
				variantsCount={Math.max(0, Math.trunc(Number(item?.variantsCount ?? 0) || 0))}
				isNew={newItemIds.has(itemId)}
				isTransitioning={isTransitioning}
				density={density}
				onSelect={() => {
					// eslint-disable-next-line no-console
					console.log('[NEW-tap]', 'list.onSelect', { itemId, isNew: newItemIds.has(itemId) });
					if (isStarCollectionSelectionActive) {
						handleToggleStarCollectionSelection(itemId);
						return;
					}
					// Priority: if there is a NEW copy waiting to be activated, the
					// tap MUST activate it — even if the catalog item has multiple
					// variants. The variants panel is for choosing which variant
					// to ADD; activation of an already-owned NEW copy never needs
					// that prompt (the variant of that copy is already decided).
					if (newItemIds.has(itemId)) {
						void handleChecklistAdd(itemId);
						return;
					}
					const variantsTotal = Math.max(0, Number(item?.variantsCount ?? 0) || 0);
					if (variantsTotal > 1) {
						openItemVersionsPanel(item);
						return;
					}
					void handleChecklistAdd(itemId);
				}}
				onLongPress={(event) =>
					isStarCollectionSelectionActive
						? undefined
						: handleOpenInspector(item, {
							x: event.nativeEvent.pageX,
							y: event.nativeEvent.pageY,
						})
				}
				delayLongPress={180}
			/>
		);
	};

	const handleChecklistAdd = useCallback(
		async (itemId: string) => {
			// TEMP DIAG (remove once NEW activation is verified): trace every
			// entry point so we can confirm the bundle is up to date and see
			// which branch the tap takes.
			// eslint-disable-next-line no-console
			console.log('[NEW-tap]', 'enter', { itemId, isNew: newItemIds.has(itemId) });
			// Ghost-tap shield: never enqueue a mutation if a pinch is active
			// or we are still inside the post-pinch cooldown.
			if (shouldRejectTap()) {
				// eslint-disable-next-line no-console
				console.log('[NEW-tap]', 'rejected:shield', {
					now: Date.now(),
					until: tapsSuppressedUntilRef.current,
					remainingMs: Math.max(0, tapsSuppressedUntilRef.current - Date.now()),
				});
				return;
			}
			if (!resolvedActorId || !itemId || !collectionId) {
				// eslint-disable-next-line no-console
				console.log('[NEW-tap]', 'rejected:scope', {
					hasActor: Boolean(resolvedActorId),
					hasItem: Boolean(itemId),
					hasCollection: Boolean(collectionId),
				});
				setError('Debes iniciar sesion con actor valido para agregar items');
				return;
			}

			const scope = {
				collectionId: String(collectionId),
				userCollectionId: userCollectionId ? String(userCollectionId) : null,
			};

			// Branch 1 — Activating an existing "New" copy (received via transfer).
			// Single source of truth: `newItemIds` is the same set the UI uses
			// to render the pulsing border and the NEW badge. If the badge is
			// visible, this branch MUST fire — never inspect Status here, the
			// store may classify a fresh arrival as 'New' or 'Unclassified'
			// depending on the backend snapshot. We pick the first copy that
			// matches either marker; if the set is stale, we just fall through
			// to Branch 2 instead of getting stuck.
			const currentCopies = userItemsMap.get(itemId) || [];
			const existingNewCopy = newItemIds.has(itemId)
				? currentCopies.find(
					(c: DisplayItem) => {
						const normalized = String((c as any).Status || '').trim().toUpperCase();
						return normalized === 'NEW' || normalized === 'UNCLASSIFIED';
					},
				)
				: undefined;
			// eslint-disable-next-line no-console
			console.log('[NEW-tap]', 'branch', {
				itemId,
				isNewSet: newItemIds.has(itemId),
				copies: currentCopies.length,
				statuses: currentCopies.map((c: DisplayItem) => (c as any).Status),
				existingNewCopyId: existingNewCopy ? String(existingNewCopy.Id || '') : null,
			});
			if (existingNewCopy) {
				const copyId = String(existingNewCopy.Id || '');
				if (!copyId) return;
				setTransitioningItemIds((prev) => {
					const next = new Set(prev);
					next.add(itemId);
					return next;
				});
				enqueueActivateNewCopy(scope, itemId, copyId);
				setTimeout(() => {
					setTransitioningItemIds((prev) => {
						if (!prev.has(itemId)) return prev;
						const next = new Set(prev);
						next.delete(itemId);
						return next;
					});
				}, 520);
				return;
			}

			// Branch 2 — Adding a fresh copy. The store applies an optimistic
			// placeholder synchronously and the debounced sync worker batches
			// rapid consecutive taps into a single backend call.
			setError(null);
			enqueueAddCopy({
				scope,
				itemId,
				status: 'Active',
				currency: preferredCurrency,
			});
		},
		// `userItemsMap` is a Map identity from the store and only changes on
		// store revisions; it's safe to include without triggering callback
		// re-creation on unrelated taps.
		[collectionId, newItemIds, preferredCurrency, resolvedActorId, userCollectionId, userItemsMap],
	);

	const renderChecklistItem = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const stagedInStarCollection = isStarCollectionSelectionActive && starCollectionSelectedItemIds.has(itemId);
		const copiesCount = stagedInStarCollection ? Math.max(1, getVisualCopiesCount(itemId)) : getVisualCopiesCount(itemId);
		const isTransitioning = transitioningItemIds.has(itemId);
		return (
			<View style={[styles.checkCell, { width: `${100 / checklistColumns}%` }]}>
				<ItemChecklist
					id={itemId}
					number={item.number || '—'}
					copiesCount={copiesCount}
					isNew={newItemIds.has(itemId)}
					isTransitioning={isTransitioning}
					onAdd={() => {
						// eslint-disable-next-line no-console
						console.log('[NEW-tap]', 'checklist.onAdd', { itemId, isNew: newItemIds.has(itemId) });
						if (isStarCollectionSelectionActive) {
							handleToggleStarCollectionSelection(itemId);
							return;
						}
						// NEW copy activation takes precedence over the variants
						// chooser (the copy already has its variant assigned).
						if (newItemIds.has(itemId)) {
							void handleChecklistAdd(itemId);
							return;
						}
						const variantsTotal = Math.max(0, Number(item?.variantsCount ?? 0) || 0);
						if (variantsTotal > 1) {
							openItemVersionsPanel(item);
							return;
						}
						void handleChecklistAdd(itemId);
					}}
					onLongPress={(event) => {
						if (isStarCollectionSelectionActive) return;
						handleChecklistLongPress(item, event);
					}}
				/>
			</View>
		);
	};

	const renderCardItem = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const stagedInStarCollection = isStarCollectionSelectionActive && starCollectionSelectedItemIds.has(itemId);
		const owned = ownedItemIds.has(itemId) || stagedInStarCollection;
		const wishlist = wishlistItemIds.has(itemId);
		const copiesCount = stagedInStarCollection ? Math.max(1, getVisualCopiesCount(itemId)) : getVisualCopiesCount(itemId);
		const isTransitioning = transitioningItemIds.has(itemId);
		const itemCollectionName = item.collectionName;
		const isSingleColumn = cardColumns === 1;
		const gridGap = isXs ? 8 : ui.rowGap;
		const gridPadding = ui.gutter;
		const gridCardWidth = Math.floor((ui.width - gridPadding * 2 - gridGap) / 2);
		const gridImageHeight = gridCardWidth * (150 / 160);
		return (
			<ItemCard
				id={itemId}
				name={item.name || `Item ${item.number || ''}`}
				number={item.number}
				tagName={item.tagName || item.collectionTagName}
				variantsCount={item.variantsCount}
				copiesCount={copiesCount}
				imageUrl={item.imageUrl}
				collectionName={itemCollectionName}
				manufacturer={item.publisherName}
				year={item.year ?? item.collection?.year}
				condition={getPrimaryCondition(itemId)}
				nickname={getPrimaryNickname(itemId)}
				rarity={item.rarity}
				owned={owned}
				isNew={newItemIds.has(itemId)}
				isTransitioning={isTransitioning}
				size={isSingleColumn ? 'md' : 'compact'}
				cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
				imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
				containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
				onSelect={() => {
					// eslint-disable-next-line no-console
					console.log('[NEW-tap]', 'card.onSelect', { itemId, isNew: newItemIds.has(itemId) });
					if (isStarCollectionSelectionActive) {
						handleToggleStarCollectionSelection(itemId);
						return;
					}
					// NEW copy activation takes precedence over the variants
					// chooser (the copy already has its variant assigned).
					if (newItemIds.has(itemId)) {
						void handleChecklistAdd(itemId);
						return;
					}
					const variantsTotal = Math.max(0, Number(item?.variantsCount ?? 0) || 0);
					if (variantsTotal > 1) {
						openItemVersionsPanel(item);
						return;
					}
					void handleChecklistAdd(itemId);
				}}
				onLongPress={(event) =>
					isStarCollectionSelectionActive
						? undefined
						: handleOpenInspector(item, {
							x: event.nativeEvent.pageX,
							y: event.nativeEvent.pageY,
						})
				}
				delayLongPress={180}
			/>
		);
	};

	const visibleItems = useMemo(() => {
		let result = sortedItems;
		if (missingOnlyFilter) {
			result = result.filter((entry) => !ownedItemIds.has(itemIdFromAny(entry)));
		}
		if (unappraisedOnly) {
			// Owned items inside the collection that still lack a CurrentEstimatedValue.
			result = result.filter((entry) => {
				const itemId = itemIdFromAny(entry);
				if (!ownedItemIds.has(itemId)) return false;
				const copy = getPrimaryCopy(itemId) as any;
				const v = Number(copy?.currentEstimatedValue ?? copy?.CurrentEstimatedValue ?? 0);
				return !Number.isFinite(v) || v <= 0;
			});
		}
		return result;
	}, [itemIdFromAny, missingOnlyFilter, unappraisedOnly, ownedItemIds, sortedItems, userItemsMap, overlayTick]);

	const hasItems = visibleItems.length > 0;

	const starCollectionFooter = useMemo(() => {
		if (!isStarCollectionSelectionActive) return null;

		return (
			<View style={[styles.starCollectionFooterWrap, { paddingHorizontal: ui.gutter }]}>
				{starCollectionError ? (
					<ThemedText style={[styles.starCollectionFooterError, { color: palette.collectorDanger }]}>
						{starCollectionError}
					</ThemedText>
				) : null}
				<Pressable
					onPress={() => {
						void handleFinalizeStarCollection();
					}}
					disabled={isFinalizingStarCollection}
					style={[
						styles.starCollectionFooterButton,
						{ borderColor: withAlpha(palette.pastelGold, 0.7) },
						isFinalizingStarCollection ? { opacity: 0.65 } : null,
					]}
				>
					<ThemedText style={[styles.starCollectionFooterButtonText, { color: palette.pastelGold }]}>
						{isFinalizingStarCollection ? t('inspectorMisc.distributing') : t('inspectorMisc.starCollectionFinalize')}
					</ThemedText>
				</Pressable>
			</View>
		);
	}, [handleFinalizeStarCollection, isFinalizingStarCollection, isStarCollectionSelectionActive, palette.collectorDanger, palette.pastelGold, starCollectionError, t, ui.gutter]);

	const renderItems = () => {
		if (isStarCollectionIntroVisible) {
			return (
				<View style={styles.starCollectionIntroStage}>
					{listHeaderSpacer}
					<View style={[styles.starCollectionIntroBody, { paddingHorizontal: ui.gutter, paddingTop: 4, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]}>
						<StarCollection
							visible
							acquisitionOptions={PRIMARY_COLLECTION_ACQUISITION_OPTIONS}
							selectedAcquisitionType={starCollectionAcquisitionType}
							step="acquisition"
							pricePaidText={starCollectionPricePaidText}
							requiresPricePaid={starCollectionRequiresPricePaid}
							errorText={starCollectionError}
							busy={isFinalizingStarCollection}
							onSelectAcquisitionType={(type) => {
								setStarCollectionError(null);
								setStarCollectionAcquisitionType(type);
							}}
							onChangePricePaidText={(value) => {
								setStarCollectionError(null);
								setStarCollectionPricePaidText(value);
							}}
							onContinue={handleContinueStarCollection}
							onFinalize={() => {
								void handleFinalizeStarCollection();
							}}
						/>
					</View>
				</View>
			);
		}

		if (!hasItems) {
			if (missingOnlyFilter && totalItemsForProgress > 0 && missingItemsForProgress === 0) {
				return (
					<View style={[styles.center, { paddingHorizontal: ui.gutter }]}>
						<ThemedText style={[styles.completeTitle, { color: palette.pastelGold }]}>
							{t('inspectorMisc.collectionCompleteTitle')}
						</ThemedText>
						<ThemedText style={[styles.completeSubtitle, { color: palette.ivoryWhite }]}>
							{t('inspectorMisc.collectionCompleteSubtitle')}
						</ThemedText>
					</View>
				);
			}
			return (
				<View style={[styles.center, { paddingHorizontal: ui.gutter }]}>
					<TabWelcome content={collectionItemsWelcome} native />
				</View>
			);
		}

		// Determinar configuración dinámica según viewMode
		const numCols = viewMode === 'checklist' && canUseChecklist ? checklistColumns : viewMode === 'card' ? cardColumns : 1;
		const columnWrapper = viewMode === 'card' && cardColumns > 1
			? [styles.cardGrid, { paddingHorizontal: ui.gutter, columnGap: isXs ? 8 : ui.rowGap, marginBottom: ui.rowGap }]
			: undefined;
		const contentStyle = viewMode === 'card' && cardColumns === 1
			? [styles.cardContentSingle, { paddingHorizontal: ui.gutter, gap: ui.sectionGap, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]
			: viewMode === 'card' && cardColumns > 1
			? [styles.cardContentContainer, { gap: ui.sectionGap, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]
			: viewMode === 'checklist'
			? [styles.checklistContent, { paddingHorizontal: ui.gutter, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]
			: [styles.listContent, { paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }];

		// Snap config solo para card single column
		const isSingleColumnCard = viewMode === 'card' && cardColumns === 1;
		const singleImageHeight = Math.min(height * 0.56, 360);
		const singleSnap = singleImageHeight + 220;
		const combinedFooter = (
			<View>
				{starCollectionFooter}
				{listFooterSpacer}
			</View>
		);

		// Determinar renderItem basado en viewMode
		const getRenderItem = () => {
			if (viewMode === 'card') return renderCardItem;
			if (viewMode === 'checklist' && canUseChecklist) return renderChecklistItem;
			return renderListRow;
		};

		return (
			<FlatList
				ref={flatListRef}
				data={visibleItems}
				// Force row re-render on any optimistic mutation (add / activate /
				// update / remove) so per-item badges (checklist, list, card) stay
				// in lock-step with the store revision. Without this, FlatList's
				// virtualization skips re-running renderItem when only nested data
				// (copies arrays / owned set membership) changes.
				extraData={`${inventoryRevision}|${transitioningItemIds.size}|${missingOnlyFilter ? 1 : 0}|${unappraisedOnly ? 1 : 0}|${isStarCollectionSelectionActive ? starCollectionSelectedItemIds.size : 0}`}
				numColumns={numCols}
				// Key solo cambia si cambia numColumns, no por viewMode
				key={`items-${numCols}`}
				keyExtractor={(item, index) => String(item.id || index)}
				onScrollToIndexFailed={(info) => {
					requestAnimationFrame(() => {
						flatListRef.current?.scrollToOffset({
							offset: Math.max(0, info.averageItemLength * info.index),
							animated: true,
						});
					});
				}}

				// Snap config: solo aplicar a single column card
				snapToInterval={isSingleColumnCard ? singleSnap : undefined}
				snapToAlignment={isSingleColumnCard ? 'start' : undefined}
				decelerationRate={isSingleColumnCard ? 'fast' : 'normal'}

				// Global scroll behavior (same for all modes)
				bounces={false}
				alwaysBounceVertical={false}
				overScrollMode="never"
				scrollEnabled={true}

				// Rendering optimization (conservative, works for all modes).
				// `removeClippedSubviews` is deliberately disabled on every mode:
				// on Android it detaches/reattaches cells as they scroll in/out of
				// the window, which combined with `extraData` revision ticks
				// produces visible full-row flashes during scroll and after any
				// optimistic mutation. We trade a bit of memory for a perfectly
				// stable, flash-free grid.
				removeClippedSubviews={false}
				maxToRenderPerBatch={16}
				windowSize={9}
				initialNumToRender={24}

				// Content layout
				contentContainerStyle={contentStyle}
				columnWrapperStyle={columnWrapper}
				ListHeaderComponent={listHeaderSpacer}
				ListFooterComponent={combinedFooter}

				// Scroll guards: block pinch-to-change-mode during any scroll in any mode.
				// Extended timeout window (500ms) ensures gesture handler fully releases before
				// unblocking pinch detection. This prevents accidental mode switches from residual
				// two-finger scroll gestures.
				onScrollBeginDrag={() => {
					if (checklistScrollReleaseTimerRef.current) {
						clearTimeout(checklistScrollReleaseTimerRef.current);
						checklistScrollReleaseTimerRef.current = null;
					}
					checklistScrollingRef.current = true;
				}}
				onMomentumScrollBegin={() => {
					if (checklistScrollReleaseTimerRef.current) {
						clearTimeout(checklistScrollReleaseTimerRef.current);
						checklistScrollReleaseTimerRef.current = null;
					}
					checklistScrollingRef.current = true;
				}}
				onScrollEndDrag={() => {
					if (checklistScrollReleaseTimerRef.current) {
						clearTimeout(checklistScrollReleaseTimerRef.current);
					}
					checklistScrollReleaseTimerRef.current = setTimeout(() => {
						checklistScrollingRef.current = false;
						checklistScrollReleaseTimerRef.current = null;
					}, 500); // Extended from 180ms to 500ms to ensure gesture release
				}}
				onMomentumScrollEnd={() => {
					if (checklistScrollReleaseTimerRef.current) {
						clearTimeout(checklistScrollReleaseTimerRef.current);
					}
					checklistScrollReleaseTimerRef.current = setTimeout(() => {
						checklistScrollingRef.current = false;
						checklistScrollReleaseTimerRef.current = null;
					}, 500); // Extended from implicit false to 500ms timeout for robustness
				}}

				// Render function
				renderItem={getRenderItem()}
			/>
		);
	};

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					<PinchGestureHandler
						onHandlerStateChange={onPinchStateChange}
						onGestureEvent={onPinchGestureEvent}
					>
						<View collapsable={false} style={styles.gestureRoot}>
							<ViewModeTransition
								mode={viewMode}
								style={styles.gestureRoot}
							>
								<ContentTransition loading={loading} style={styles.gestureRoot}>
									{error ? (
										<View style={[styles.center, { paddingHorizontal: ui.gutter }]}>
											<ThemedText style={[styles.error, { color: palette.collectorDanger }]}>{error}</ThemedText>
										</View>
									) : (
										renderItems()
									)}
								</ContentTransition>
							</ViewModeTransition>
						</View>
					</PinchGestureHandler>
				</SafeAreaView>
			</View>
			<ItemInspector
				visible={inspectorVisible}
				origin={inspectorOrigin}
				item={inspectorItem}

				copies={inspectorCopies}
				selectedCopyId={inspectorCopyId}
				hydratingCopy={inspectorHydrating}
				collectionName={inspectorCollectionLabel}


				onCopyDeleted={(deletedId) => {
					// Server has already confirmed the deletion at this point
					// (the inspector calls removeItemFromInventory before
					// invoking this callback). Update the store with the
					// confirmed removal — this is the ONLY place we write to
					// the store from a server-confirmed event in this screen.
					const id = String(deletedId || '');
					if (!id || !collectionId) return;

					applyServerConfirmedRemoval(
						{
							collectionId: String(collectionId),
							userCollectionId: userCollectionId ? String(userCollectionId) : null,
						},
						id,
					);

					// Keep the inspector's local copy list in sync so the
					// detail panel reflects the deletion immediately.
					setInspectorCopies((prev) => {
						const next = prev.filter((c: any) => String(c?.id || c?.Id || '') !== id);
						setInspectorCopyId((prevSelected) => {
							if (prevSelected && String(prevSelected) !== id) return prevSelected;
							const fallback = String(next[0]?.Id || (next[0] as any)?.Id || '').trim();
							return fallback || null;
						});
						return next;
					});
				}}
				onClose={() => {
					inspectorHydrationSeqRef.current += 1;
					setInspectorHydrating(false);
					setInspectorVisible(false);
					setInspectorOrigin(null);
					setInspectorItem(null);
					setInspectorStatus(undefined);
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
		backgroundColor: 'transparent',
	},
	safeArea: {
		flex: 1,
	},
	gestureRoot: {
		flex: 1,
	},
	center: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 20,
	},
	error: {
		fontSize: 14,
		textAlign: 'center',
	},
	listContent: {
		paddingBottom: 120,
	},
	checklistContent: {
		paddingHorizontal: 16,
		paddingBottom: 120,
	},
	cardContentContainer: {
		paddingBottom: 120,
		gap: 14,
	},
	cardContentSingle: {
		paddingHorizontal: 16,
		paddingBottom: 120,
		gap: 18,
		alignItems: 'center',
	},
	cardGrid: {
		justifyContent: 'flex-start',
		marginBottom: 14,
	},
	row: {
		flexDirection: 'row',
		gap: 12,
		borderRadius: 12,
		borderWidth: 1,
		padding: 12,
	},
	checkCell: {
		alignItems: 'center',
		justifyContent: 'center',
		paddingVertical: 6,
	},
	starCollectionIntroStage: {
		flex: 1,
	},
	starCollectionIntroBody: {
		flex: 1,
	},
	starCollectionFooterWrap: {
		paddingTop: 18,
		paddingBottom: 12,
		gap: 8,
	},
	starCollectionFooterError: {
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '600',
		textAlign: 'center',
	},
	starCollectionFooterButton: {
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'transparent',
	},
	starCollectionFooterButtonText: {
		fontSize: 12.5,
		fontWeight: '700',
		letterSpacing: 0.6,
		textTransform: 'uppercase',
	},
	collectionHeaderOverlayRoot: {
		width: '100%',
		gap: 2,
	},
	collectionHeaderProgressRow: {
		width: '100%',
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 8,
		marginTop: -6,
	},
	collectionHeaderTrackShell: {
		position: 'relative',
		flex: 1,
	},
	collectionHeaderMetaPressable: {
		alignItems: 'center',
		justifyContent: 'center',
	},
	collectionHeaderMetaSlot: {
		width: 84,
		height: 20,
		position: 'relative',
		overflow: 'hidden',
		alignSelf: 'center',
		alignItems: 'center',
		justifyContent: 'center',
	},
	collectionHeaderMetaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		position: 'absolute',
		right: 0,
		left: 0,
	},
	collectionHeaderMissingWrap: {
		position: 'absolute',
		right: 0,
		left: 0,
		alignItems: 'center',
		justifyContent: 'center',
	},
	collectionHeaderProgressTrack: {
		height: 8,
		borderRadius: 999,
		overflow: 'hidden',
	},
	collectionHeaderProgressFill: {
		height: '100%',
		borderRadius: 999,
	},
	collectionHeaderProgressPulse: {
		position: 'absolute',
		left: -4,
		right: -4,
		top: -4,
		bottom: -4,
		borderRadius: 999,
	},
	collectionHeaderOwnedText: {
		fontSize: 10,
		fontWeight: '700',
		letterSpacing: 0.1,
	},
	collectionHeaderMetaText: {
		fontSize: 10,
		fontWeight: '500',
		letterSpacing: 0.1,
	},
	collectionHeaderCopiesText: {
		fontSize: 10,
		fontWeight: '500',
		letterSpacing: 0.1,
	},
	collectionHeaderMissingOnlyText: {
		fontSize: 10,
		fontWeight: '700',
		letterSpacing: 0.1,
		textAlign: 'center',
	},
	completeTitle: {
		fontSize: 26,
		fontWeight: '800',
		letterSpacing: 0.4,
		textAlign: 'center',
		marginBottom: 8,
	},
	completeSubtitle: {
		fontSize: 15,
		fontWeight: '500',
		textAlign: 'center',
		opacity: 0.85,
	},
});
