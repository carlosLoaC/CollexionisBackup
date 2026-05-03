import { useTabLayer } from '@/contexts/TabLayerContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { searchApi } from '@collexionis/lib';
import { MaterialIcons } from '@expo/vector-icons';
import { Camera, MapView, PointAnnotation, UserLocation, UserTrackingMode, type CameraRef } from '@maplibre/maplibre-react-native';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import * as Location from 'expo-location';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NativeModules, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const MAP_STYLE_PRIMARY = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
const MAP_STYLE_FALLBACK = 'https://demotiles.maplibre.org/style.json';

interface MapLocation {
	latitude: number;
	longitude: number;
}

interface CommercePlace {
	id: string;
	name: string;
	latitude: number;
	longitude: number;
	category?: string;
	distance?: number;
}

export default function DiscoverScreen() {
	const palette = useThemePalette();
	const { menuVisualHeight } = useTabLayer();
	const headerOwnerId = 'Tab:Discover';
	const hasNativeMapLibre = useMemo(() => Boolean((NativeModules as Record<string, unknown>)?.MLRNModule), []);

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [userLocation, setUserLocation] = useState<MapLocation | null>(null);
	const [places, setPlaces] = useState<CommercePlace[]>([]);
	const [mapStyleUrl, setMapStyleUrl] = useState(MAP_STYLE_PRIMARY);
	const [followUser, setFollowUser] = useState(false);
 	const cameraRef = useRef<CameraRef>(null);

	const discoverChips = useMemo(
		() => [
			{ key: 'location', icon: 'location' as const, label: userLocation ? 'Ubicación lista' : 'Sin ubicación', tone: (userLocation ? 'success' : 'warn') as 'success' | 'warn' },
			{ key: 'places', icon: 'storefront' as const, label: 'Lugares', value: places.length, tone: 'info' as const },
		],
		[userLocation, places.length],
	);

	const discoverHeaderOverlay = useMemo(
		() => <CollectorLayerHeader title="menu.items.Discover" header={{ chips: discoverChips }} />,
		[discoverChips],
	);

	useHeaderOverlay({ ownerId: headerOwnerId, content: discoverHeaderOverlay, priority: 20 });

	const mapRegion = useMemo(() => {
		if (!userLocation) return null;
		return {
			latitude: userLocation.latitude,
			longitude: userLocation.longitude,
			latitudeDelta: 0.08,
			longitudeDelta: 0.08,
		};
	}, [userLocation]);

	const cameraBounds = useMemo(() => {
		if (!mapRegion) return null;
		const allPoints: Array<{ lat: number; lng: number }> = [
			{ lat: mapRegion.latitude, lng: mapRegion.longitude },
			...places.map((place) => ({ lat: place.latitude, lng: place.longitude })),
		];

		const minLat = Math.min(...allPoints.map((point) => point.lat));
		const maxLat = Math.max(...allPoints.map((point) => point.lat));
		const minLng = Math.min(...allPoints.map((point) => point.lng));
		const maxLng = Math.max(...allPoints.map((point) => point.lng));

		const hasSpan = Math.abs(maxLat - minLat) > 0.00001 || Math.abs(maxLng - minLng) > 0.00001;
		if (!hasSpan) return null;

		return {
			ne: [maxLng, maxLat] as [number, number],
			sw: [minLng, minLat] as [number, number],
		};
	}, [mapRegion, places]);

	const handleMapFailLoading = useCallback(() => {
		if (mapStyleUrl !== MAP_STYLE_FALLBACK) {
			setMapStyleUrl(MAP_STYLE_FALLBACK);
		}
	}, [mapStyleUrl]);

	const recenterToUser = useCallback(() => {
		if (!mapRegion || !cameraRef.current) return;
		setFollowUser(true);
		cameraRef.current.setCamera({
			centerCoordinate: [mapRegion.longitude, mapRegion.latitude],
			zoomLevel: 15,
			animationDuration: 650,
			animationMode: 'easeTo',
		});
	}, [mapRegion]);

	useEffect(() => {
		if (!cameraRef.current || !mapRegion) return;
		if (cameraBounds) {
			cameraRef.current.setCamera({
				bounds: {
					ne: cameraBounds.ne,
					sw: cameraBounds.sw,
					paddingTop: 96,
					paddingRight: 48,
					paddingBottom: 120,
					paddingLeft: 48,
				},
				animationDuration: 700,
				animationMode: 'easeTo',
			});
			return;
		}

		cameraRef.current.setCamera({
			centerCoordinate: [mapRegion.longitude, mapRegion.latitude],
			zoomLevel: 14,
			animationDuration: 500,
			animationMode: 'easeTo',
		});
	}, [cameraBounds, mapRegion]);

	const loadData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		try {
			if (mode === 'initial') setLoading(true);
			setError(null);

			// Request location permissions
			const { status } = await Location.requestForegroundPermissionsAsync();
			if (status !== 'granted') {
				setError('Permiso de ubicación rechazado');
				if (mode === 'initial') setLoading(false);
				return;
			}

			// Get current location
			const location = await Location.getCurrentPositionAsync({
				accuracy: Location.Accuracy.Balanced,
			});

			const currentLoc: MapLocation = {
				latitude: location.coords.latitude,
				longitude: location.coords.longitude,
			};
			setUserLocation(currentLoc);

			// Search for nearby commerce places
			try {
				const searchResults = await searchApi.globalSearch('commerce');

				// Convert search results to map places
				const mapPlaces: CommercePlace[] = [];
				if (searchResults?.results && Array.isArray(searchResults.results)) {
					searchResults.results.forEach((result: any) => {
						if (result.latitude && result.longitude) {
							const distance = calculateDistance(
								currentLoc.latitude,
								currentLoc.longitude,
								result.latitude,
								result.longitude
							);
							mapPlaces.push({
								id: result.id || String(Math.random()),
								name: result.name || result.title || 'Lugar',
								latitude: result.latitude,
								longitude: result.longitude,
								category: result.category,
								distance,
							});
						}
					});
				}

				setPlaces(mapPlaces.slice(0, 15)); // Limit to 15 places
			} catch {
				// If search fails, just show user location
				setPlaces([]);
			}

			if (mode === 'initial') setLoading(false);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Error al cargar ubicación');
			if (mode === 'initial') setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadData('initial');
	}, [loadData]);

	// Welcome / Welcome+Error / Loading -> patron canonico unificado del ecosistema
	if (loading || error || !userLocation) {
		return (
			<ApiDataTab
				title="menu.items.Discover"
				loading={loading}
				error={error}
				onRefresh={() => void loadData('refresh')}
			>
				{/* empty -> ApiDataTab renders TabWelcome automatically */}
			</ApiDataTab>
		);
	}

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					{!hasNativeMapLibre ? (
						<View style={styles.contentLayer}>
							<View style={styles.mapFallback}>
								<ThemedText style={[styles.mapFallbackTitle, { color: palette.textPrimary }]}>MapLibre no disponible en este binario</ThemedText>
								<ThemedText style={[styles.mapFallbackText, { color: palette.textSecondary }]}>Recompila la app nativa para habilitar el mapa pro con renderizado fluido por GPU.</ThemedText>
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
											onDidFailLoadingMap={handleMapFailLoading}
										>
											<Camera
												ref={cameraRef}
												followUserLocation={followUser}
												followUserMode={UserTrackingMode.FollowWithHeading}
												followZoomLevel={15}
												followPitch={0}
											/>
											<UserLocation visible />
											<PointAnnotation id="current-user" coordinate={[mapRegion.longitude, mapRegion.latitude]} title="Tu ubicación">
												<View style={styles.userPin} />
											</PointAnnotation>

											{places.map((place) => (
												<PointAnnotation
													key={place.id}
													id={`place-${place.id}`}
													coordinate={[place.longitude, place.latitude]}
													title={place.name}
													snippet={place.distance !== undefined ? `${place.distance.toFixed(1)} km` : place.category}
												>
													<View style={styles.placePin} />
												</PointAnnotation>
											))}
										</MapView>

										<Pressable
											style={[styles.recenterButton, { backgroundColor: palette.collectorSurfaceSoft, borderColor: palette.collectorBorderSoft, bottom: Math.max(menuVisualHeight + 86, 104) }]}
											onPress={recenterToUser}
										>
											<MaterialIcons name={followUser ? 'explore' : 'my-location'} size={18} color={palette.textPrimary} />
										</Pressable>

										<View style={[styles.mapOverlay, { backgroundColor: palette.collectorSurfaceSoft, borderColor: palette.collectorBorderSoft, bottom: Math.max(menuVisualHeight + 10, 16) }]}>
											<ThemedText style={[styles.mapOverlayText, { color: palette.textPrimary }]}>
												{places.length > 0 ? `${places.length} lugares cercanos` : 'Sin lugares cercanos en esta zona'}
											</ThemedText>
										</View>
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
	const R = 6371; // Earth radius in km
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
	message: {
		paddingHorizontal: 16,
		marginBottom: 8,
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
		width: 16,
		height: 16,
		borderRadius: 8,
		backgroundColor: '#1F8EFA',
		borderWidth: 3,
		borderColor: '#FFFFFF',
	},
	placePin: {
		width: 14,
		height: 14,
		borderRadius: 7,
		backgroundColor: '#F59E0B',
		borderWidth: 2,
		borderColor: '#FFFFFF',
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
	emptyWrap: {
		flex: 1,
		paddingTop: 10,
	},
});
