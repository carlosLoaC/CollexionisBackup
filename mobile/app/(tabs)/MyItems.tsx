import { ItemCard } from '@/components/features/Item.card';
import { ItemChecklist } from '@/components/features/Item.checklist';
import { ItemList } from '@/components/features/Item.list';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import { useMyItemsViewMode } from '@/contexts/MyItemsViewModeContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { emitInventoryRefresh, shouldRefreshForTopic, subscribeInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi, mapInventoryItemContractToDisplay, wikiApi } from '@collexionis/lib';
import type { DisplayItem } from '@collexionis/lib/models';
import { useIsFocused } from '@react-navigation/native';
import { TabLoadingState } from '@/components/ui/TabLoadingState';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { useAuth } from '@/contexts/AuthContext';
import { useLocalSearchParams } from 'expo-router';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    StyleSheet,
    View,
    useWindowDimensions
} from 'react-native';
import { PinchGestureHandler } from 'react-native-gesture-handler';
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

const mapInventoryCopy = (copy: any): DisplayItem => mapInventoryItemContractToDisplay(copy);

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

export default function MyItemsScreen() {
	const palette = useThemePalette();
	const { height, width } = useWindowDimensions();
	const ui = useCollectorResponsive();
	const { user, actorId } = useAuth();
	const isFocused = useIsFocused();
	const params = useLocalSearchParams<{ collectionId?: string; collectionName?: string; userCollectionId?: string; focusNew?: string }>();
	const collectionId = params?.collectionId;
	const collectionName = params?.collectionName;
	const userCollectionId = params?.userCollectionId;
	const resolvedActorId = useMemo(() => actorId || user?.actorId || null, [actorId, user?.actorId]);
	const { contentTopInset, menuHeight } = useTabLayer();

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [collection, setCollection] = useState<any | null>(null);
	const [items, setItems] = useState<DisplayItem[]>([]);
	const [userItemsMap, setUserItemsMap] = useState<Map<string, DisplayItem[]>>(new Map());
	const [ownedItemIds, setOwnedItemIds] = useState<Set<string>>(new Set());
	const [wishlistItemIds, setWishlistItemIds] = useState<Set<string>>(new Set());
	const [newItemIds, setNewItemIds] = useState<Set<string>>(new Set());
	const [transitioningItemIds, setTransitioningItemIds] = useState<Set<string>>(new Set());
	const { viewMode, setViewMode } = useMyItemsViewMode();
	const [inspectorVisible, setInspectorVisible] = useState(false);
	const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
	const [inspectorItem, setInspectorItem] = useState<any | null>(null);
	const [inspectorStatus, setInspectorStatus] = useState<string | undefined>(undefined);
	const [inspectorCopies, setInspectorCopies] = useState<DisplayItem[]>([]);
	const [inspectorCopyId, setInspectorCopyId] = useState<string | null>(null);
	const [inspectorHydrating, setInspectorHydrating] = useState(false);
	const [refreshSequence, setRefreshSequence] = useState(0);
	const loadSequenceRef = useRef(0);
	const flatListRef = useRef<FlatList<any> | null>(null);
	const inspectorHydrationSeqRef = useRef(0);
	const checklistScrollingRef = useRef(false);
	const checklistScrollReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const refreshDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const suppressSelfRefreshUntilRef = useRef(0);
	// Debounced batch-add queue: rapid checklist taps accumulate here and a
	// single bulk request is sent when the user stops tapping for a moment.
	const pendingAddsRef = useRef<Map<string, number>>(new Map());
	const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const flushInFlightRef = useRef(false);
	const shouldFocusNewOnOpenRef = useRef(String(params?.focusNew || '') === '1');
	const density = ui.isLg ? 'md' : ui.density;
	const isXs = ui.isXs;
	const isSm = ui.isSm;
	const checklistColumns = ui.checklistColumns;
	const cardColumns = ui.cardColumns;
	const listHeaderSpacer = useMemo(() => <View style={{ height: contentTopInset }} />, [contentTopInset]);
	const listFooterSpacer = useMemo(() => <View style={{ height: menuHeight }} />, [menuHeight]);
	const sortedItems = useMemo(() => sortItemsForDisplay(items), [items]);
	const myItemsWelcome = useTabWelcomeContent('MyItems');

	const canUseChecklist =
		collection?.numberingType === 'NUMBERED' || collection?.numberingType === 'ALPHANUMERIC';
	const { onPinchStateChange: rawOnPinchStateChange } = usePinchViewMode({
		currentMode: viewMode,
		setMode: setViewMode,
		allowedModes: canUseChecklist ? ['card', 'list', 'checklist'] : ['card', 'list'],
		isScrollBlockedRef: checklistScrollingRef,
	});
	// Block pinch mode-switch while the list is scrolling (prevents accidental
	// mode changes on two-finger scroll in any view mode, not just checklist).
	const onPinchStateChange = useCallback(
		(event: { nativeEvent?: Record<string, unknown> }) => {
			if (checklistScrollingRef.current) return;
			rawOnPinchStateChange(event as Parameters<typeof rawOnPinchStateChange>[0]);
		},
		[rawOnPinchStateChange],
	);

	useEffect(() => {
		if (!canUseChecklist && viewMode === 'checklist') {
			setViewMode('list');
		}
	}, [canUseChecklist, setViewMode, viewMode]);

	const loadData = useCallback(async (options?: { showLoader?: boolean }) => {
		const mySeq = ++loadSequenceRef.current;
		const showLoader = options?.showLoader ?? false;
		if (!collectionId) {
			if (showLoader) {
				setLoading(false);
			}
			return;
		}
		try {
			if (showLoader) {
				setLoading(true);
			}
			setError(null);
			const col = await wikiApi.getCollection(String(collectionId));
			if (mySeq !== loadSequenceRef.current) return;
			setCollection(col);

			if (resolvedActorId) {
				const scopedData = await inventoryApi.getCollectionItemsWithUserData(
					resolvedActorId,
					String(collectionId),
					userCollectionId ? String(userCollectionId) : undefined,
				);
				if (mySeq !== loadSequenceRef.current) return;
				const scopedItems = scopedData.Items;
				const ownedSet = new Set<string>();
				const wishlistSet = new Set<string>();
				const copyMap = new Map<string, any[]>();

				const templateItems = scopedItems
					.map((entry: any) => {
						const template = entry?.TemplateItem;
						const itemId = String(template?.Id || '');
						if (!itemId) return null;
						const templateCollection = template?.Collection;
						const resolvedPublisherName = template?.PublisherName || templateCollection?.PublisherName || null;
						const resolvedTagName = templateCollection?.CollectionTagName || templateCollection?.TagName || null;
						const versions = Array.isArray(template?.Versions) ? template.Versions : [];
						const latestVersion = versions[0] || null;

						const ownedCopies = Array.isArray(entry?.OwnedCopies) ? entry.OwnedCopies.map(mapInventoryCopy) : [];
						const wishlistCopies = Array.isArray(entry?.WishlistCopies) ? entry.WishlistCopies.map(mapInventoryCopy) : [];
						copyMap.set(itemId, [...ownedCopies, ...wishlistCopies]);

						if (ownedCopies.length > 0) {
							ownedSet.add(itemId);
						} else if (wishlistCopies.length > 0) {
							wishlistSet.add(itemId);
						}

						return {
							...template,
							id: itemId,
							name: template?.Name,
							number: template?.Number,
							imageUrl: template?.ImageUrl || latestVersion?.ImageUrl || templateCollection?.PrimaryImageUrl || templateCollection?.ImageUrl,
							description: template?.Description,
							itemVersionId: latestVersion?.Id || template?.ItemVersionId || null,
							itemVersion: latestVersion,
							versionName: latestVersion?.VersionName,
							versionCode: latestVersion?.VersionCode,
							colorVariant: latestVersion?.ColorVariant,
							finish: latestVersion?.finish,
							gradingService: latestVersion?.GradingService,
							gradeValue: latestVersion?.GradeValue,
							estimatedValue: latestVersion?.EstimatedValue,
							autographDetails: latestVersion?.AutographDetails,
							serialNumberRange: latestVersion?.SerialNumberRange,
							rarity: template?.Rarity || latestVersion?.Rarity,
							tagName: resolvedTagName,
							collectionTagName: resolvedTagName,
							collectionName: template?.CollectionName || templateCollection?.Name || col?.name || collectionName,
							publisherName: resolvedPublisherName,
							year: templateCollection?.Year,
							collection:
								templateCollection || {
									name: col?.name || collectionName,
									year: col?.year,
									publisherName: resolvedPublisherName || col?.publisherName,
									publisher: col?.publisher,
								},
						};
					})
					.filter(Boolean);

				setItems(sortItemsForDisplay(templateItems));
				setUserItemsMap(copyMap);
				setOwnedItemIds(ownedSet);
				setWishlistItemIds(wishlistSet);
				// Items con status 'New' = recibidos por transferencia, pendientes de confirmar
				const newSet = new Set<string>();
				for (const itemId of ownedSet) {
					const copies = copyMap.get(itemId) || [];
					if (copies.some((c) => c.status === 'New')) {
						newSet.add(itemId);
					}
				}
				setNewItemIds(newSet);
			} else {
				if (mySeq !== loadSequenceRef.current) return;
				setError('No se detecto actor autenticado para cargar tus items.');
				setItems([]);
				setUserItemsMap(new Map());
				setOwnedItemIds(new Set());
				setWishlistItemIds(new Set());
				setNewItemIds(new Set());
			}
		} catch (err) {
			if (mySeq !== loadSequenceRef.current) return;
			setError(err instanceof Error ? err.message : 'Error al cargar items');
			setItems([]);
			setUserItemsMap(new Map());
			setOwnedItemIds(new Set());
			setWishlistItemIds(new Set());
			setNewItemIds(new Set());
		} finally {
			if (showLoader && mySeq === loadSequenceRef.current) {
				setLoading(false);
			}
		}
	}, [collectionId, collectionName, resolvedActorId, userCollectionId]);

	const itemIdFromAny = useCallback((item: any) => String(item?.id || ''), []);

	// Referencia mutable para loadData para uso en listeners sin re-crear effects
	const loadDataRef = useRef(loadData);
	useEffect(() => {
		loadDataRef.current = loadData;
	}, [loadData]);

	// Carga inicial (solo cuando el componente monta o cambian los parámetros críticos)
	useEffect(() => {
		loadData({ showLoader: true });
	}, [collectionId, resolvedActorId, userCollectionId, loadData]);

	// Refrescar cuando el tab vuelve a estar enfocado Y hay un refresh pendiente
	useEffect(() => {
		if (!isFocused || refreshSequence === 0) return;
		loadDataRef.current?.();
	}, [isFocused, refreshSequence]);

	// Listener de refresh events - no depende de loadData, usa la ref
	useEffect(() => {
		const unsubscribe = subscribeInventoryRefresh((topic) => {
			if (shouldRefreshForTopic(topic, ['items', 'wishlist', 'collections'])) {
				if (Date.now() < suppressSelfRefreshUntilRef.current) {
					return;
				}

				if (isFocused) {
					if (refreshDebounceTimerRef.current) {
						clearTimeout(refreshDebounceTimerRef.current);
					}
					refreshDebounceTimerRef.current = setTimeout(() => {
						loadDataRef.current?.();
						refreshDebounceTimerRef.current = null;
					}, 140);
				} else {
					setRefreshSequence((prev) => prev + 1);
				}
			}
		});
		return () => {
			if (refreshDebounceTimerRef.current) {
				clearTimeout(refreshDebounceTimerRef.current);
				refreshDebounceTimerRef.current = null;
			}
			unsubscribe();
		};
	}, [isFocused]);

	useEffect(() => {
		if (!isFocused || loading || !sortedItems.length || !shouldFocusNewOnOpenRef.current) return;

		const firstNewIndex = sortedItems.findIndex((entry) => newItemIds.has(itemIdFromAny(entry)));
		shouldFocusNewOnOpenRef.current = false;

		if (firstNewIndex < 0) return;

		requestAnimationFrame(() => {
			flatListRef.current?.scrollToIndex({
				index: firstNewIndex,
				animated: true,
				viewPosition: 0.25,
			});
		});
	}, [isFocused, itemIdFromAny, loading, newItemIds, sortedItems]);

	const inspectorItemId = inspectorItem
		? String(inspectorItem.id || '')
		: '';
	const inspectorOwned = inspectorItemId ? ownedItemIds.has(inspectorItemId) : false;
	const inspectorWishlist = inspectorItemId ? wishlistItemIds.has(inspectorItemId) : false;
	const inspectorNumber = inspectorItem?.number;
	const inspectorCollectionLabel = inspectorItem?.collectionName || collectionName;

	const hydrateInspectorCopies = useCallback(async (itemId: string) => {
		if (!resolvedActorId || !collectionId) return;
		const requestSeq = ++inspectorHydrationSeqRef.current;
		setInspectorHydrating(true);
		try {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const scopedData = await inventoryApi.getCollectionItemsWithUserData(
					resolvedActorId,
					String(collectionId),
					userCollectionId ? String(userCollectionId) : undefined,
				);
				if (requestSeq !== inspectorHydrationSeqRef.current) return;

				const scopedItems = scopedData.Items as any[];
				const target = scopedItems.find((entry: any) => String(entry?.TemplateItem?.Id || '') === itemId);
				const ownedCopies = Array.isArray(target?.OwnedCopies) ? target.OwnedCopies.map(mapInventoryCopy) : [];
				const wishlistCopies = Array.isArray(target?.WishlistCopies) ? target.WishlistCopies.map(mapInventoryCopy) : [];
				const nextCopies = [...ownedCopies, ...wishlistCopies];

				if (nextCopies.length > 0) {
					const firstCopyId = nextCopies[0]?.id || '';
					setInspectorCopies(nextCopies);
					setInspectorCopyId(firstCopyId || null);

					setUserItemsMap((prev) => {
						const next = new Map(prev);
						next.set(itemId, nextCopies);
						return next;
					});
					if (ownedCopies.length > 0) {
						setOwnedItemIds((prev) => new Set(prev).add(itemId));
						setWishlistItemIds((prev) => {
							const next = new Set(prev);
							next.delete(itemId);
							return next;
						});
							const hasNew = ownedCopies.some((c: DisplayItem) => c.status === 'New');
						if (hasNew) {
							setNewItemIds((prev) => new Set(prev).add(itemId));
						} else {
							setNewItemIds((prev) => { const n = new Set(prev); n.delete(itemId); return n; });
						}
						setInspectorStatus(undefined);
					} else if (wishlistCopies.length > 0) {
						setInspectorStatus('InWishlist');
					}
					return;
				}

				if (attempt < 2) {
					await new Promise((resolve) => setTimeout(resolve, 220));
				}
			}
		} finally {
			if (requestSeq === inspectorHydrationSeqRef.current) {
				setInspectorHydrating(false);
			}
		}
	}, [collectionId, resolvedActorId, userCollectionId]);

	const handleOpenInspector = useCallback((item: any, origin: { x: number; y: number }) => {
		const itemId = String(item.id || '');
		const copies = userItemsMap.get(itemId) || [];
		const isOwnedNow = ownedItemIds.has(itemId);
		setInspectorItem(item);
		setInspectorOrigin(origin);
		setInspectorStatus(wishlistItemIds.has(itemId) ? 'InWishlist' : undefined);
		setInspectorCopies(copies);
					setInspectorCopyId(copies[0]?.id || null);
		setInspectorVisible(true);

		if (isOwnedNow && copies.length === 0) {
			void hydrateInspectorCopies(itemId);
		} else {
			setInspectorHydrating(false);
		}
	}, [hydrateInspectorCopies, ownedItemIds, userItemsMap, wishlistItemIds]);

	const handleChecklistLongPress = useCallback((item: any, origin: { x: number; y: number }) => {
		if (checklistScrollingRef.current) return;
		handleOpenInspector(item, origin);
	}, [handleOpenInspector]);

	const getVisualCopiesCount = (itemId: string): number => {
		const rawCopies = (userItemsMap.get(itemId) || []).length;
		return ownedItemIds.has(itemId) ? Math.max(1, rawCopies) : rawCopies;
	};

	const getPrimaryCondition = (itemId: string): string | undefined => {
		const copies = userItemsMap.get(itemId) || [];
		if (!copies.length) return undefined;
		const preferredCopy =
			copies.find((c) => c.status !== 'InWishlist') ||
			copies[0];
		return preferredCopy?.condition;
	};

	const renderListRow = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const owned = ownedItemIds.has(itemId);
		const wishlist = wishlistItemIds.has(itemId);
		const copiesCount = getVisualCopiesCount(itemId);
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
				year={item.year}
				condition={getPrimaryCondition(itemId)}
				rarity={item.rarity}
				userStatus={owned ? (copiesCount > 1 ? 'MULTIPLE' : 'OWNED') : wishlist ? 'WISHLISTED' : 'NONE'}
				userCopies={copiesCount}
				isNew={newItemIds.has(itemId)}
				isTransitioning={isTransitioning}
				density={density}
				onSelect={() => handleChecklistAdd(itemId)}
				onLongPress={(event) =>
					handleOpenInspector(item, {
						x: event.nativeEvent.pageX,
						y: event.nativeEvent.pageY,
					})
				}
				delayLongPress={500}
			/>
		);
	};

	const handleChecklistAdd = useCallback(
		async (itemId: string) => {
			if (!resolvedActorId || !itemId) {
				setError('Debes iniciar sesion con actor valido para agregar items');
				return;
			}

			// Branch 1 — Activating an existing "New" copy (received via transfer).
			// This is a different operation than creating a copy, so we keep it
			// as a single immediate request. It is rare and not part of the rapid
			// tap flow that overloads the server.
			const existingCopiesNow = userItemsMap.get(itemId) || [];
			const existingNewCopy = existingCopiesNow.find((c: DisplayItem) => c.status === 'New');
			if (existingNewCopy) {
				const copyId = String(existingNewCopy.id || '');
				if (!copyId) return;
				try {
					setTransitioningItemIds((prev) => {
						const next = new Set(prev);
						next.add(itemId);
						return next;
					});
					setOwnedItemIds((prev) => new Set(prev).add(itemId));
					setNewItemIds((prev) => {
						const n = new Set(prev);
						n.delete(itemId);
						return n;
					});
					setUserItemsMap((prev) => {
						const next = new Map(prev);
						const updated = (next.get(itemId) || []).map((c) =>
							c.id === copyId ? { ...c, status: 'Active' } : c,
						);
						next.set(itemId, updated);
						return next;
					});
					await inventoryApi.updateInventoryItem(copyId, { Status: 'Active' });
					suppressSelfRefreshUntilRef.current = Date.now() + 900;
					emitInventoryRefresh('items');
					emitInventoryRefresh('collections');
				} catch (err) {
					setError(err instanceof Error ? err.message : 'Error al activar copia');
				} finally {
					setTimeout(() => {
						setTransitioningItemIds((prev) => {
							const next = new Set(prev);
							next.delete(itemId);
							return next;
						});
					}, 520);
				}
				return;
			}

			// Branch 2 — Adding a fresh copy. Rapid taps must NOT issue one POST
			// each (that collapses the server). Queue the tap, update UI
			// optimistically, and let the debounced flush send a single batch.
			setError(null);
			setTransitioningItemIds((prev) => {
				const next = new Set(prev);
				next.add(itemId);
				return next;
			});
			setOwnedItemIds((prev) => new Set(prev).add(itemId));
			setWishlistItemIds((prev) => {
				const next = new Set(prev);
				next.delete(itemId);
				return next;
			});
			// Append an optimistic placeholder copy so getVisualCopiesCount reflects the tap immediately.
			setUserItemsMap((prev) => {
				const next = new Map(prev);
				const arr = next.get(itemId) ? [...(next.get(itemId) as DisplayItem[])] : [];
				arr.push({
					id: `__pending::${itemId}::${Date.now()}::${arr.length}`,
					status: 'Active',
				} as DisplayItem);
				next.set(itemId, arr);
				return next;
			});

			pendingAddsRef.current.set(
				itemId,
				(pendingAddsRef.current.get(itemId) || 0) + 1,
			);
			scheduleFlushPendingAdds();
		},
		// scheduleFlushPendingAdds is declared below; including resolvedActorId/userItemsMap is sufficient.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[resolvedActorId, userItemsMap],
	);

	const flushPendingAdds = useCallback(async () => {
		if (flushInFlightRef.current) return;
		if (pendingAddsRef.current.size === 0) return;
		if (!resolvedActorId) return;

		const snapshot = Array.from(pendingAddsRef.current.entries());
		pendingAddsRef.current.clear();
		flushInFlightRef.current = true;

		try {
			const entries = snapshot.map(([itemId, count]) => ({
				itemId,
				userCollectionId: userCollectionId ? String(userCollectionId) : undefined,
				count,
				status: 'Active' as const,
			}));

			await inventoryApi.addItemsToInventoryBatch(entries);

			// Single authoritative refetch reconciles placeholder copies into real ones.
			const scopedData = await inventoryApi.getCollectionItemsWithUserData(
				resolvedActorId,
				String(collectionId),
				userCollectionId ? String(userCollectionId) : undefined,
			);
			const scopedItems = scopedData.Items as any[];
			const touchedItemIds = new Set(snapshot.map(([id]) => id));

			setUserItemsMap((prev) => {
				const next = new Map(prev);
				for (const entry of scopedItems) {
					const id = String(entry?.TemplateItem?.Id || '');
					if (!id || !touchedItemIds.has(id)) continue;
					const owned = Array.isArray(entry?.OwnedCopies) ? entry.OwnedCopies.map(mapInventoryCopy) : [];
					const wishlist = Array.isArray(entry?.WishlistCopies) ? entry.WishlistCopies.map(mapInventoryCopy) : [];
					next.set(id, [...owned, ...wishlist]);
				}
				return next;
			});
			setOwnedItemIds((prev) => {
				const next = new Set(prev);
				for (const entry of scopedItems) {
					const id = String(entry?.TemplateItem?.Id || '');
					if (!id || !touchedItemIds.has(id)) continue;
					const owned = Array.isArray(entry?.OwnedCopies) ? entry.OwnedCopies : [];
					if (owned.length > 0) next.add(id); else next.delete(id);
				}
				return next;
			});

			suppressSelfRefreshUntilRef.current = Date.now() + 900;
			emitInventoryRefresh('items');
			emitInventoryRefresh('collections');
			emitInventoryRefresh('wishlist');
		} catch (err) {
			// Re-queue snapshot so the user's taps are not lost; next interaction retries.
			for (const [id, count] of snapshot) {
				pendingAddsRef.current.set(id, (pendingAddsRef.current.get(id) || 0) + count);
			}
			setError(err instanceof Error ? err.message : 'Error al agregar items al inventario');
		} finally {
			flushInFlightRef.current = false;
			// Clear transitioning flags for items we just synced.
			setTransitioningItemIds((prev) => {
				if (prev.size === 0) return prev;
				const next = new Set(prev);
				for (const [id] of snapshot) next.delete(id);
				return next;
			});
			// If new taps arrived during the in-flight call, drain them.
			if (pendingAddsRef.current.size > 0) {
				scheduleFlushPendingAdds();
			}
		}
	}, [resolvedActorId, userCollectionId, collectionId]);

	const scheduleFlushPendingAdds = useCallback(() => {
		if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
		flushTimerRef.current = setTimeout(() => {
			flushTimerRef.current = null;
			void flushPendingAdds();
		}, 700);
	}, [flushPendingAdds]);

	// Flush any pending adds when the screen unmounts so taps are never lost.
	useEffect(() => {
		return () => {
			if (flushTimerRef.current) {
				clearTimeout(flushTimerRef.current);
				flushTimerRef.current = null;
			}
			if (pendingAddsRef.current.size > 0) {
				void flushPendingAdds();
			}
		};
	}, [flushPendingAdds]);

	const renderChecklistItem = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const copiesCount = getVisualCopiesCount(itemId);
		const isFresh = newItemIds.has(itemId);
		const isTransitioning = transitioningItemIds.has(itemId);
		return (
			<View style={[styles.checkCell, { width: `${100 / checklistColumns}%` }]}>
				<ItemChecklist
					id={itemId}
					number={item.number || '—'}
					copiesCount={copiesCount}
					isNew={isFresh}
					newCount={isFresh ? 1 : 0}
					isTransitioning={isTransitioning}
					onAdd={handleChecklistAdd}
					onLongPress={(event) => handleChecklistLongPress(item, event)}
				/>
			</View>
		);
	};

	const renderCardItem = ({ item }: { item: any }) => {
		const itemId = String(item.id || '');
		const owned = ownedItemIds.has(itemId);
		const wishlist = wishlistItemIds.has(itemId);
		const copiesCount = getVisualCopiesCount(itemId);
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
				copiesCount={copiesCount}
				imageUrl={item.imageUrl}
				collectionName={itemCollectionName}
				manufacturer={item.publisherName}
				year={item.year}
				condition={getPrimaryCondition(itemId)}
				rarity={item.rarity}
				owned={owned}
				isNew={newItemIds.has(itemId)}
				isTransitioning={isTransitioning}
				size={isSingleColumn ? 'md' : 'compact'}
				cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
				imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
				containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
				onSelect={() => handleChecklistAdd(itemId)}
				onLongPress={(event) =>
					handleOpenInspector(item, {
						x: event.nativeEvent.pageX,
						y: event.nativeEvent.pageY,
					})
				}
				delayLongPress={500}
			/>
		);
	};

	const hasItems = sortedItems.length > 0;

	const renderItems = () => {
		if (!hasItems) {
			return (
				<View style={[styles.center, { paddingHorizontal: ui.gutter }]}>
					<TabWelcome content={myItemsWelcome} native />
				</View>
			);
		}

		// Determinar configuración dinámica según viewMode
		const numCols = viewMode === 'checklist' && canUseChecklist ? checklistColumns : viewMode === 'card' ? cardColumns : 1;
		const columnWrapper = viewMode === 'card' && cardColumns > 1
			? [styles.cardGrid, { paddingHorizontal: ui.gutter, columnGap: isXs ? 8 : ui.rowGap, marginBottom: ui.rowGap }]
			: undefined;
		const contentStyle = viewMode === 'card' && cardColumns === 1
			? [styles.cardContentSingle, { paddingHorizontal: ui.gutter, gap: ui.sectionGap, paddingBottom: Math.max(menuHeight + 20, 112) }]
			: viewMode === 'card' && cardColumns > 1
			? [styles.cardContentContainer, { gap: ui.sectionGap, paddingBottom: Math.max(menuHeight + 20, 112) }]
			: viewMode === 'checklist'
			? [styles.checklistContent, { paddingHorizontal: ui.gutter, paddingBottom: Math.max(menuHeight + 20, 112) }]
			: [styles.listContent, { paddingBottom: Math.max(menuHeight + 20, 112) }];

		// Snap config solo para card single column
		const isSingleColumnCard = viewMode === 'card' && cardColumns === 1;
		const singleImageHeight = Math.min(height * 0.56, 360);
		const singleSnap = singleImageHeight + 220;

		// Determinar renderItem basado en viewMode
		const getRenderItem = () => {
			if (viewMode === 'card') return renderCardItem;
			if (viewMode === 'checklist' && canUseChecklist) return renderChecklistItem;
			return renderListRow;
		};

		const isChecklistMode = viewMode === 'checklist' && canUseChecklist;

		return (
			<FlatList
				ref={flatListRef}
				data={sortedItems}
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

				// Rendering optimization (conservative, works for all modes)
				removeClippedSubviews={!isChecklistMode}
				maxToRenderPerBatch={12}
				windowSize={5}

				// Content layout
				contentContainerStyle={contentStyle}
				columnWrapperStyle={columnWrapper}
				ListHeaderComponent={listHeaderSpacer}
				ListFooterComponent={listFooterSpacer}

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
					<PinchGestureHandler onHandlerStateChange={onPinchStateChange}>
						<View collapsable={false} style={styles.gestureRoot}>
							<ViewModeTransition
								mode={viewMode}
								style={styles.gestureRoot}
								fadeFrom={viewMode === 'checklist' ? 0.92 : 0.88}
							>
								{loading ? (
									<TabLoadingState />
								) : error ? (
									<View style={[styles.center, { paddingHorizontal: ui.gutter }]}>
										<ThemedText style={[styles.error, { color: palette.collectorDanger }]}>{error}</ThemedText>
									</View>
								) : (
									renderItems()
								)}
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
});
