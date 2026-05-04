import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { type LocationPrecision, getLocationPrecision, setLocationPrecision } from '@/utils/location-sync';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { searchApi, type SearchResult } from '@collexionis/lib';
import { MaterialIcons } from '@expo/vector-icons';
import { Camera, MapView, PointAnnotation, UserLocation, UserTrackingMode, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, NativeModules, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const MAP_STYLE_PRIMARY = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
const MAP_STYLE_FALLBACK = 'https://demotiles.maplibre.org/style.json';
const DISCOVER_SETTINGS_KEY = '@collexionis.discover.settings';
const DISTANCE_OPTIONS_KM = [5, 10, 25, 50, 100] as const;
const DISCOVER_QUERY_SEEDS = ['commerce', 'event', 'collection', 'item'] as const;

interface MapLocation {
	latitude: number;
	longitude: number;
}

type DiscoverPlaceKind = 'item' | 'collection' | 'shop' | 'event' | 'profile' | 'sponsored' | 'other';

interface DiscoverPlace {
	id: string;
	name: string;
	latitude: number;
	longitude: number;
	category?: string;
	distance?: number;
	description?: string;
	kind: DiscoverPlaceKind;
}

const normalizeResultType = (type: string | undefined): string => {
	if (type === 'publisher') return 'organization';
	if (type === 'item_version') return 'itemVersion';
	if (type === 'collection_tag') return 'collectionTag';
	if (type === 'user' || type === 'account') return 'profile';
	if (type === 'group') return 'clan';
	return String(type || '').trim();
};

const resolvePlaceKind = (result: SearchResult): DiscoverPlaceKind => {
	const normalizedType = normalizeResultType(String(result.type || ''));
	const context = String((result as any).context || '').toLowerCase();
	const name = String(result.name || '').toLowerCase();

	if (normalizedType === 'item' || normalizedType === 'itemVersion') return 'item';
	if (normalizedType === 'collection' || normalizedType === 'collectionTag') return 'collection';
	if (normalizedType === 'organization') return 'shop';
	if (normalizedType === 'event' || context.includes('evento')) return 'event';
	if (normalizedType === 'profile' || normalizedType === 'clan') return 'profile';
	if (context.includes('sponsor') || context.includes('patrocin') || name.includes('sponsor')) return 'sponsored';
	return 'other';
};

const resolveMarkerIcon = (kind: DiscoverPlaceKind): keyof typeof MaterialIcons.glyphMap => {
	switch (kind) {
		case 'item':
			return 'inventory-2';
		case 'collection':
			return 'layers';
		case 'shop':
			return 'storefront';
		case 'event':
			return 'local-activity';
		case 'profile':
			return 'person-pin-circle';
		case 'sponsored':
			return 'campaign';
		default:
			return 'place';
	}
};

export default function DiscoverScreen() {
	const palette = useThemePalette();
	const { t } = useI18n();
	const { menuVisualHeight } = useTabLayer();
	const headerOwnerId = 'Tab:Discover';
	const hasNativeMapLibre = useMemo(() => Boolean((NativeModules as Record<string, unknown>)?.MLRNModule), []);

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [userLocation, setUserLocation] = useState<MapLocation | null>(null);
	const [places, setPlaces] = useState<DiscoverPlace[]>([]);
	const [selectedPlace, setSelectedPlace] = useState<DiscoverPlace | null>(null);
	const [mapStyleUrl, setMapStyleUrl] = useState(MAP_STYLE_PRIMARY);
	const [followUser, setFollowUser] = useState(true);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [maxDistanceKm, setMaxDistanceKm] = useState<number>(25);
	const [showOnlyNearby, setShowOnlyNearby] = useState(true);
	const [locationPrecision, setLocationPrecisionMode] = useState<LocationPrecision>('exact');
	const cameraRef = useRef<CameraRef>(null);
	const detailAnim = useRef(new Animated.Value(0)).current;

	const discoverHeaderOverlay = useMemo(
		() => (
			<CollectorLayerHeader
				title="menu.items.Discover"
				header={{
					rightSlot: (
						<Pressable
							hitSlop={8}
							onPress={() => setSettingsOpen(true)}
							style={({ pressed }) => [
								styles.settingsTrigger,
								{
									borderColor: palette.collectorAccent,
									backgroundColor: withAlpha(palette.collectorAccent, 0.18),
									opacity: pressed ? 0.8 : 1,
								},
							]}
						>
							<MaterialIcons name="settings" size={18} color={palette.collectorAccent} />
						</Pressable>
					),
				}}
			/>
		),
		[palette.collectorAccent],
	);

	useHeaderOverlay({ ownerId: headerOwnerId, content: discoverHeaderOverlay, priority: 20 });

	useEffect(() => {
		void (async () => {
			try {
				const raw = await AsyncStorage.getItem(DISCOVER_SETTINGS_KEY);
				if (raw) {
					const parsed = JSON.parse(raw) as { maxDistanceKm?: number; showOnlyNearby?: boolean };
					if (typeof parsed.maxDistanceKm === 'number' && DISTANCE_OPTIONS_KM.includes(parsed.maxDistanceKm as (typeof DISTANCE_OPTIONS_KM)[number])) {
						setMaxDistanceKm(parsed.maxDistanceKm);
					}
					if (typeof parsed.showOnlyNearby === 'boolean') {
						setShowOnlyNearby(parsed.showOnlyNearby);
					}
				}
				const precision = await getLocationPrecision();
				setLocationPrecisionMode(precision);
			} catch {
				// Non-blocking.
			}
		})();
	}, []);

	useEffect(() => {
		Animated.timing(detailAnim, {
			toValue: selectedPlace ? 1 : 0,
			duration: selectedPlace ? 240 : 180,
			easing: selectedPlace ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
			useNativeDriver: true,
		}).start();
	}, [detailAnim, selectedPlace]);

	const persistDiscoverSettings = useCallback(async (next: { maxDistanceKm?: number; showOnlyNearby?: boolean }) => {
		const payload = { maxDistanceKm, showOnlyNearby, ...next };
		await AsyncStorage.setItem(DISCOVER_SETTINGS_KEY, JSON.stringify(payload)).catch(() => null);
	}, [maxDistanceKm, showOnlyNearby]);

	const mapRegion = useMemo(() => {
		if (!userLocation) return null;
		return {
			latitude: userLocation.latitude,
			longitude: userLocation.longitude,
		};
	}, [userLocation]);

	const handleMapFailLoading = useCallback(() => {
		if (mapStyleUrl !== MAP_STYLE_FALLBACK) {
			setMapStyleUrl(MAP_STYLE_FALLBACK);
		}
	}, [mapStyleUrl]);

	const recenterToUser = useCallback(() => {
		if (!mapRegion || !cameraRef.current) return;
		setSelectedPlace(null);
		setFollowUser(true);
		cameraRef.current.setCamera({
			centerCoordinate: [mapRegion.longitude, mapRegion.latitude],
			zoomLevel: 14.8,
			animationDuration: 650,
			animationMode: 'easeTo',
		});
	}, [mapRegion]);

	const openPlace = useCallback((place: DiscoverPlace) => {
		setFollowUser(false);
		setSelectedPlace(place);
		if (!cameraRef.current) return;
		cameraRef.current.setCamera({
			centerCoordinate: [place.longitude, place.latitude],
			zoomLevel: 15.2,
			animationDuration: 420,
			animationMode: 'easeTo',
		});
	}, []);

	useEffect(() => {
		if (!cameraRef.current || !mapRegion) return;
		cameraRef.current.setCamera({
			centerCoordinate: [mapRegion.longitude, mapRegion.latitude],
			zoomLevel: 14.8,
			animationDuration: 420,
			animationMode: 'easeTo',
		});
	}, [mapRegion]);

	const loadData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		try {
			if (mode === 'initial') setLoading(true);
			setError(null);

			const { status } = await Location.requestForegroundPermissionsAsync();
			if (status !== 'granted') {
				setError(t('discover.errors.permissionDenied'));
				if (mode === 'initial') setLoading(false);
				return;
			}

			const accuracy = locationPrecision === 'exact' ? Location.Accuracy.High : Location.Accuracy.Balanced;
			const location = await Location.getCurrentPositionAsync({ accuracy });

			const currentLoc: MapLocation = {
				latitude: location.coords.latitude,
				longitude: location.coords.longitude,
			};
			setUserLocation(currentLoc);
			setFollowUser(true);

			try {
				const responses = await Promise.allSettled(
					DISCOVER_QUERY_SEEDS.map((seed) => searchApi.globalSearch(seed, 18, undefined, 'Discover')),
				);

				const merged = new Map<string, DiscoverPlace>();
				responses.forEach((entry) => {
					if (entry.status !== 'fulfilled') return;
					const rows = Array.isArray(entry.value?.results) ? entry.value.results : [];
					rows.forEach((result: SearchResult) => {
						const latitude = Number((result as any).latitude ?? (result as any).data?.latitude);
						const longitude = Number((result as any).longitude ?? (result as any).data?.longitude);
						if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

						const distance = calculateDistance(currentLoc.latitude, currentLoc.longitude, latitude, longitude);
						if (showOnlyNearby && distance > maxDistanceKm) return;

						const type = normalizeResultType(String(result.type || 'other'));
						const id = `${type}:${String(result.id || Math.random())}`;
						if (merged.has(id)) return;

						merged.set(id, {
							id,
							name: String(result.name || t('discover.labels.untitled')),
							latitude,
							longitude,
							category: String((result as any).context || (result as any).category || type),
							distance,
							description: String(result.description || ''),
							kind: resolvePlaceKind(result),
						});
					});
				});

				const nextPlaces = Array.from(merged.values())
					.sort((left, right) => (left.distance ?? Number.MAX_SAFE_INTEGER) - (right.distance ?? Number.MAX_SAFE_INTEGER))
					.slice(0, 30);

				setPlaces(nextPlaces);
			} catch {
				setPlaces([]);
			}

			if (mode === 'initial') setLoading(false);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('discover.errors.loadLocation'));
			if (mode === 'initial') setLoading(false);
		}
	}, [locationPrecision, maxDistanceKm, showOnlyNearby, t]);

	useEffect(() => {
		void loadData('initial');
	}, [loadData]);

	if (loading || error || !userLocation) {
		return <ApiDataTab title="menu.items.Discover" loading={loading} error={error} onRefresh={() => void loadData('refresh')} />;
	}

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
					<Pressable style={styles.modalOverlay} onPress={() => setSettingsOpen(false)} />
					<View style={[styles.modalSheet, { backgroundColor: palette.collectorSurface, borderColor: palette.collectorBorderStrong }]}>
						<ThemedText style={[styles.modalTitle, { color: palette.collectorTextHeading }]}>{t('discover.settings.title')}</ThemedText>
						<ThemedText style={[styles.modalSubtitle, { color: palette.collectorTextMeta }]}>{t('discover.settings.subtitle')}</ThemedText>

						<View style={styles.optionRow}>
							<ThemedText style={[styles.optionLabel, { color: palette.collectorTextBody }]}>{t('discover.settings.maxDistance')}</ThemedText>
							<View style={styles.optionRail}>
								{DISTANCE_OPTIONS_KM.map((km) => {
									const active = maxDistanceKm === km;
									return (
										<Pressable
											key={`km-${km}`}
											onPress={() => {
												setMaxDistanceKm(km);
												void persistDiscoverSettings({ maxDistanceKm: km });
												void loadData('refresh');
											}}
											style={({ pressed }) => [
												styles.optionPill,
												{
													borderColor: active ? palette.collectorAccent : palette.collectorBorderStrong,
													backgroundColor: active ? palette.collectorAccent : palette.collectorSurfaceAlt,
													opacity: pressed ? 0.84 : 1,
												},
											]}
										>
											<ThemedText style={[styles.optionPillText, { color: active ? palette.obsidianBlack : palette.collectorTextHeading }]}>{km} km</ThemedText>
										</Pressable>
									);
								})}
							</View>
						</View>

						<View style={styles.optionRow}>
							<ThemedText style={[styles.optionLabel, { color: palette.collectorTextBody }]}>{t('discover.settings.onlyNearby')}</ThemedText>
							<Pressable
								onPress={() => {
									const next = !showOnlyNearby;
									setShowOnlyNearby(next);
									void persistDiscoverSettings({ showOnlyNearby: next });
									void loadData('refresh');
								}}
								style={({ pressed }) => [
									styles.toggle,
									{
										borderColor: showOnlyNearby ? palette.collectorSuccess : palette.collectorBorderStrong,
										backgroundColor: showOnlyNearby ? palette.collectorSuccess : palette.collectorSurfaceAlt,
										opacity: pressed ? 0.84 : 1,
									},
								]}
							>
								<MaterialIcons name={showOnlyNearby ? 'check-circle' : 'radio-button-unchecked'} size={16} color={showOnlyNearby ? palette.obsidianBlack : palette.collectorTextMeta} />
								<ThemedText style={[styles.toggleText, { color: showOnlyNearby ? palette.obsidianBlack : palette.collectorTextHeading }]}>
									{showOnlyNearby ? t('discover.settings.on') : t('discover.settings.off')}
								</ThemedText>
							</Pressable>
						</View>

						<View style={styles.optionRow}>
							<ThemedText style={[styles.optionLabel, { color: palette.collectorTextBody }]}>{t('discover.settings.precision')}</ThemedText>
							<View style={styles.optionRail}>
								{(['off', 'approximate', 'exact'] as const).map((mode) => {
									const active = locationPrecision === mode;
									return (
										<Pressable
											key={`precision-${mode}`}
											onPress={() => {
												setLocationPrecisionMode(mode);
												void setLocationPrecision(mode);
												void loadData('refresh');
											}}
											style={({ pressed }) => [
												styles.optionPill,
												{
													borderColor: active ? palette.actionBlue : palette.collectorBorderStrong,
													backgroundColor: active ? palette.actionBlue : palette.collectorSurfaceAlt,
													opacity: pressed ? 0.84 : 1,
												},
											]}
										>
											<ThemedText style={[styles.optionPillText, { color: active ? palette.ivoryWhite : palette.collectorTextHeading }]}>
												{t(`discover.settings.precisionModes.${mode}`)}
											</ThemedText>
										</Pressable>
									);
								})}
							</View>
						</View>

						<View style={[styles.privacyBox, { borderColor: palette.collectorBorderStrong, backgroundColor: palette.collectorSurfaceAlt }]}>
							<ThemedText style={[styles.privacyTitle, { color: palette.collectorTextHeading }]}>{t('discover.settings.privacyTitle')}</ThemedText>
							<ThemedText style={[styles.privacyText, { color: palette.collectorTextMeta }]}>{t('discover.settings.privacyText')}</ThemedText>
						</View>
					</View>
				</Modal>

				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					{!hasNativeMapLibre ? (
						<View style={styles.contentLayer}>
							<View style={styles.mapFallback}>
								<ThemedText style={[styles.mapFallbackTitle, { color: palette.textPrimary }]}>{t('discover.errors.mapUnavailableTitle')}</ThemedText>
								<ThemedText style={[styles.mapFallbackText, { color: palette.textSecondary }]}>{t('discover.errors.mapUnavailableText')}</ThemedText>
							</View>
						</View>
					) : (
						<View style={styles.contentLayer}>
							<View style={styles.mapContent}>
								{mapRegion ? (
									<View style={[styles.mapContainer, { backgroundColor: palette.collectorSurface }]}>
										<MapView
											style={styles.mapView}
											mapStyle={mapStyleUrl}
											logoEnabled={false}
											attributionEnabled={false}
											compassEnabled
											rotateEnabled
											pitchEnabled
											preferredFramesPerSecond={60}
											onRegionWillChange={(event) => {
												if (event?.properties?.isUserInteraction && followUser) {
													setFollowUser(false);
												}
											}}
											onPress={() => setSelectedPlace(null)}
											onDidFailLoadingMap={handleMapFailLoading}
										>
											<Camera
												ref={cameraRef}
												defaultSettings={{
													centerCoordinate: [mapRegion.longitude, mapRegion.latitude],
													zoomLevel: 14.8,
												}}
												followUserLocation={followUser}
												followUserMode={UserTrackingMode.FollowWithHeading}
												followZoomLevel={15}
												followPitch={0}
											/>
											<UserLocation visible />
											<PointAnnotation id="current-user" coordinate={[mapRegion.longitude, mapRegion.latitude]} title={t('discover.labels.yourLocation')}>
												<View style={styles.userPin} />
											</PointAnnotation>

											{places.map((place) => {
												const selected = selectedPlace?.id === place.id;
												return (
													<PointAnnotation
														key={place.id}
														id={`place-${place.id}`}
														coordinate={[place.longitude, place.latitude]}
														title={place.name}
														snippet={place.distance !== undefined ? `${place.distance.toFixed(1)} km` : place.category}
														onSelected={() => openPlace(place)}
													>
														<View
															style={[
																styles.placePin,
																{
																	backgroundColor: selected ? palette.collectorAccent : palette.collectorSurface,
																	borderColor: selected ? palette.collectorAccent : palette.collectorBorderStrong,
																},
															]}
														>
															<MaterialIcons name={resolveMarkerIcon(place.kind)} size={15} color={selected ? palette.obsidianBlack : palette.collectorTextHeading} />
														</View>
													</PointAnnotation>
												);
											})}
										</MapView>

										<Pressable
											style={[styles.recenterButton, { backgroundColor: palette.collectorSurfaceSoft, borderColor: palette.collectorBorderSoft, bottom: Math.max(menuVisualHeight + 86, 104) }]}
											onPress={recenterToUser}
										>
											<MaterialIcons name={followUser ? 'explore' : 'my-location'} size={18} color={palette.textPrimary} />
										</Pressable>

										<View style={[styles.mapOverlay, { backgroundColor: palette.collectorSurfaceSoft, borderColor: palette.collectorBorderSoft, bottom: Math.max(menuVisualHeight + 10, 16) }]}>
											<ThemedText style={[styles.mapOverlayText, { color: palette.textPrimary }]}>
												{places.length > 0 ? t('discover.labels.nearbyCount', { count: places.length }) : t('discover.labels.noNearby')}
											</ThemedText>
										</View>

										<Animated.View
											pointerEvents={selectedPlace ? 'auto' : 'none'}
											style={[
												styles.detailCard,
												{
													borderColor: palette.collectorBorderStrong,
													backgroundColor: palette.collectorSurface,
													bottom: Math.max(menuVisualHeight + 62, 76),
													opacity: detailAnim,
													transform: [
														{
															translateY: detailAnim.interpolate({
																inputRange: [0, 1],
																outputRange: [18, 0],
															}),
														},
														{
															scale: detailAnim.interpolate({
																inputRange: [0, 1],
																outputRange: [0.96, 1],
															}),
														},
													],
												},
											]}
										>
											{selectedPlace ? (
												<>
													<View style={styles.detailHeader}>
														<View style={[styles.detailIconWrap, { backgroundColor: withAlpha(palette.collectorAccent, 0.18), borderColor: palette.collectorAccent }]}>
															<MaterialIcons name={resolveMarkerIcon(selectedPlace.kind)} size={18} color={palette.collectorAccent} />
														</View>
														<View style={styles.detailTitleWrap}>
															<ThemedText style={[styles.detailTitle, { color: palette.collectorTextHeading }]} numberOfLines={1}>{selectedPlace.name}</ThemedText>
															<ThemedText style={[styles.detailMeta, { color: palette.collectorTextMeta }]} numberOfLines={1}>
																{t(`discover.kinds.${selectedPlace.kind}`)}
																{selectedPlace.distance !== undefined ? ` · ${selectedPlace.distance.toFixed(1)} km` : ''}
															</ThemedText>
														</View>
														<Pressable hitSlop={8} onPress={() => setSelectedPlace(null)}>
															<MaterialIcons name="close" size={18} color={palette.collectorTextMeta} />
														</Pressable>
													</View>

													<ThemedText style={[styles.detailDescription, { color: palette.collectorTextBody }]} numberOfLines={3}>
														{selectedPlace.description || selectedPlace.category || t('discover.labels.noDescription')}
													</ThemedText>
												</>
											) : null}
										</Animated.View>
									</View>
								) : null}
							</View>
						</View>
					)}
				</SafeAreaView>
			</View>
		</TabScreen>
	);
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const R = 6371;
	const dLat = toRad(lat2 - lat1);
	const dLon = toRad(lon2 - lon1);
	const a =
		Math.sin(dLat / 2) * Math.sin(dLat / 2) +
		Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	return R * c;
}

function toRad(degrees: number): number {
	return degrees * (Math.PI / 180);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: 'transparent',
	},
	safeArea: {
		flex: 1,
	},
	contentLayer: {
		flex: 1,
	},
	mapContent: {
		flex: 1,
	},
	mapContainer: {
		flex: 1,
		width: '100%',
		overflow: 'hidden',
	},
	mapView: {
		height: '100%',
		width: '100%',
	},
	userPin: {
		width: 18,
		height: 18,
		borderRadius: 9,
		backgroundColor: '#1F8EFA',
		borderWidth: 3,
		borderColor: '#FFFFFF',
	},
	placePin: {
		width: 30,
		height: 30,
		borderRadius: 15,
		borderWidth: 2,
		alignItems: 'center',
		justifyContent: 'center',
	},
	mapFallback: {
		flex: 1,
		paddingHorizontal: 16,
		paddingVertical: 20,
		justifyContent: 'center',
		alignItems: 'center',
		gap: 8,
	},
	mapFallbackTitle: {
		fontSize: 16,
		fontWeight: '700',
		textAlign: 'center',
	},
	mapFallbackText: {
		fontSize: 13,
		lineHeight: 19,
		textAlign: 'center',
	},
	mapOverlay: {
		position: 'absolute',
		left: 12,
		right: 12,
		bottom: 16,
		borderWidth: 1,
		borderRadius: 10,
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	mapOverlayText: {
		fontSize: 12,
		fontWeight: '600',
		textAlign: 'center',
	},
	settingsTrigger: {
		width: 34,
		height: 34,
		borderRadius: 17,
		borderWidth: 1.5,
		alignItems: 'center',
		justifyContent: 'center',
	},
	modalOverlay: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(0,0,0,0.55)',
	},
	modalSheet: {
		position: 'absolute',
		left: 12,
		right: 12,
		bottom: 14,
		borderWidth: 1.5,
		borderRadius: 18,
		paddingHorizontal: 14,
		paddingVertical: 14,
		gap: 12,
	},
	modalTitle: {
		fontSize: 18,
		fontWeight: '800',
	},
	modalSubtitle: {
		fontSize: 12,
		lineHeight: 18,
	},
	optionRow: {
		gap: 8,
	},
	optionLabel: {
		fontSize: 12,
		fontWeight: '700',
		letterSpacing: 0.3,
		textTransform: 'uppercase',
	},
	optionRail: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
	},
	optionPill: {
		borderWidth: 2,
		borderRadius: 999,
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	optionPillText: {
		fontSize: 12,
		fontWeight: '800',
	},
	toggle: {
		alignSelf: 'flex-start',
		borderWidth: 2,
		borderRadius: 999,
		paddingHorizontal: 12,
		paddingVertical: 8,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
	},
	toggleText: {
		fontSize: 12,
		fontWeight: '800',
	},
	privacyBox: {
		borderWidth: 1.5,
		borderRadius: 12,
		paddingHorizontal: 10,
		paddingVertical: 9,
		gap: 4,
	},
	privacyTitle: {
		fontSize: 12,
		fontWeight: '700',
	},
	privacyText: {
		fontSize: 11,
		lineHeight: 16,
	},
	recenterButton: {
		position: 'absolute',
		right: 12,
		width: 42,
		height: 42,
		borderRadius: 21,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
	},
	detailCard: {
		position: 'absolute',
		left: 12,
		right: 12,
		borderWidth: 1,
		borderRadius: 18,
		paddingHorizontal: 14,
		paddingVertical: 12,
		gap: 10,
		shadowColor: '#000000',
		shadowOpacity: 0.16,
		shadowRadius: 16,
		shadowOffset: { width: 0, height: 10 },
		elevation: 8,
	},
	detailHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	detailIconWrap: {
		width: 34,
		height: 34,
		borderRadius: 17,
		borderWidth: 1.5,
		alignItems: 'center',
		justifyContent: 'center',
	},
	detailTitleWrap: {
		flex: 1,
		minWidth: 0,
	},
	detailTitle: {
		fontSize: 15,
		fontWeight: '800',
	},
	detailMeta: {
		fontSize: 11,
		marginTop: 2,
	},
	detailDescription: {
		fontSize: 12,
		lineHeight: 18,
	},
});
