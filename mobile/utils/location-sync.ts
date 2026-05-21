import { profileApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from './profile-local-first';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

export type LocationPrecision = 'off' | 'approximate' | 'exact';

type Coords = {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
};

type ProfileCacheEntry = {
  profileId: string;
  countryCode?: string;
  city?: string;
  geoCountryCode?: string;
  geoCity?: string;
};

const LOCATION_MODE_KEY = '@collexionis.location.mode';
const LOCATION_LAST_SYNC_KEY = '@collexionis.location.lastSync';
const MIN_UPLOAD_INTERVAL_MS = 30_000;
const MIN_MOVEMENT_METERS = 60;
const HEARTBEAT_SYNC_MS = 10 * 60_000; // 10 min (kept as safety net only; watcher is the primary signal)

const profileCache = new Map<string, ProfileCacheEntry>();

let liveStopFn: (() => void) | null = null;
let liveWatcher: { remove: () => void } | null = null;
let liveHeartbeat: ReturnType<typeof setInterval> | null = null;
let lastUploadedAt = 0;
let lastUploadedCoords: Coords | null = null;

export type LastLocationSync = {
  latitude?: number;
  longitude?: number;
  accuracy?: number | null;
  precision: LocationPrecision;
  timestamp: string;
  source: 'gps' | 'fallback';
};

export async function getLocationPrecision(): Promise<LocationPrecision> {
  try {
    const value = await AsyncStorage.getItem(LOCATION_MODE_KEY);
    if (value === 'off' || value === 'approximate' || value === 'exact') {
      return value;
    }
  } catch {
  }
  return 'exact';
}

export async function setLocationPrecision(mode: LocationPrecision): Promise<void> {
  try {
    await AsyncStorage.setItem(LOCATION_MODE_KEY, mode);
  } catch {
  }
}

export async function getLastLocationSync(): Promise<LastLocationSync | null> {
  try {
    const raw = await AsyncStorage.getItem(LOCATION_LAST_SYNC_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LastLocationSync;
  } catch {
    return null;
  }
}

function toApproximateCoordinates(latitude: number, longitude: number) {
  return {
    latitude: Number(latitude.toFixed(2)),
    longitude: Number(longitude.toFixed(2)),
  };
}

function haversineMeters(a: Coords, b: Coords): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusMeters = 6371000;

  const latDelta = toRadians(b.latitude - a.latitude);
  const lonDelta = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const x =
    Math.sin(latDelta / 2) * Math.sin(latDelta / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(lonDelta / 2) * Math.sin(lonDelta / 2);
  const y = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));

  return earthRadiusMeters * y;
}

async function resolveProfile(authUserId: string): Promise<ProfileCacheEntry | null> {
  const cached = profileCache.get(authUserId);
  if (cached?.profileId) return cached;

  const profile = await getMyProfileLocalFirst(authUserId).catch(() => null);
  if (!profile?.id) return null;

  const resolved: ProfileCacheEntry = {
    profileId: profile.id,
    countryCode: profile.countryCode || undefined,
    city: profile.city || undefined,
    geoCountryCode: profile.geoCountryCode || undefined,
    geoCity: profile.geoCity || undefined,
  };
  profileCache.set(authUserId, resolved);
  return resolved;
}

async function persistSyncSnapshot(payload: LastLocationSync): Promise<void> {
  await AsyncStorage.setItem(LOCATION_LAST_SYNC_KEY, JSON.stringify(payload)).catch(() => null);
}

async function resolveCurrentPrecision(): Promise<LocationPrecision> {
  return getLocationPrecision().catch(() => 'exact');
}

/**
 * Fallback path for cases where the user does not grant GPS permission or
 * has location services disabled. We do NOT write fake/derived coordinates;
 * we only persist the precision flag so the backend knows distance is
 * unavailable for this profile and the UI hides the distance pill.
 */
async function pushFallbackLocation(
  authUserId: string,
  precisionOverride?: LocationPrecision,
): Promise<void> {
  const resolved = await resolveProfile(authUserId);
  if (!resolved?.profileId) return;

  const precision = precisionOverride || (await resolveCurrentPrecision());

  const timestamp = new Date().toISOString();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

  if (timezone) {
    await profileApi
      .updateProfile(resolved.profileId, { timezone })
      .catch(() => null);
  }

  const settingsPayload = {
    locationPrecision: precision,
  };

  await profileApi.updateProfileSettings(resolved.profileId, settingsPayload).catch(async () => {
    await profileApi.createProfileSettings(resolved.profileId, settingsPayload).catch(() => null);
  });

  await persistSyncSnapshot({
    precision,
    timestamp,
    source: 'fallback',
  });
}

const GPS_FIX_TIMEOUT_MS = 10_000;
const LAST_KNOWN_MAX_AGE_MS = 5 * 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

/**
 * Acquire the best real GPS fix possible, robustly:
 *  - kick off `getCurrentPositionAsync` AND `getLastKnownPositionAsync` in parallel
 *  - cap getCurrent with a hard timeout so the login flow never hangs
 *  - prefer the fresh fix; otherwise the cached one if recent enough
 *  - never returns synthetic / locale-derived coords
 */
async function getBestAvailableCoords(
  mode: LocationPrecision,
): Promise<Coords | null> {
  const preferredAccuracy =
    mode === 'exact' ? Location.Accuracy.High : Location.Accuracy.Balanced;

  const currentPromise = withTimeout(
    Location.getCurrentPositionAsync({ accuracy: preferredAccuracy }),
    GPS_FIX_TIMEOUT_MS,
  );

  const lastKnownPromise = Location
    .getLastKnownPositionAsync({
      maxAge: LAST_KNOWN_MAX_AGE_MS,
      requiredAccuracy: mode === 'exact' ? 150 : 1500,
    })
    .catch(() => null);

  const [current, lastKnown] = await Promise.all([currentPromise, lastKnownPromise]);

  const fresh = current?.coords;
  if (fresh) {
    return {
      latitude: fresh.latitude,
      longitude: fresh.longitude,
      accuracy: fresh.accuracy ?? undefined,
    };
  }

  const cached = lastKnown?.coords;
  if (cached) {
    return {
      latitude: cached.latitude,
      longitude: cached.longitude,
      accuracy: cached.accuracy ?? undefined,
    };
  }

  return null;
}

async function pushGpsLocation(
  authUserId: string,
  coords: Coords,
  options?: {
    force?: boolean;
    approximate?: boolean;
    updateCountry?: boolean;
  },
): Promise<void> {
  const resolved = await resolveProfile(authUserId);
  if (!resolved?.profileId) return;

  const force = Boolean(options?.force);
  const approximate = Boolean(options?.approximate);
  const updateCountry = Boolean(options?.updateCountry);

  const nextCoords = approximate
    ? toApproximateCoordinates(coords.latitude, coords.longitude)
    : { latitude: coords.latitude, longitude: coords.longitude };

  const now = Date.now();
  if (!force && lastUploadedCoords) {
    const timeDelta = now - lastUploadedAt;
    const movedMeters = haversineMeters(lastUploadedCoords, nextCoords);
    if (timeDelta < MIN_UPLOAD_INTERVAL_MS && movedMeters < MIN_MOVEMENT_METERS) {
      return;
    }
  }

  let geoCountryCode = resolved.geoCountryCode || resolved.countryCode;
  let geoCity = resolved.geoCity || resolved.city;
  if (updateCountry) {
    const reverse = await Location.reverseGeocodeAsync({
      latitude: nextCoords.latitude,
      longitude: nextCoords.longitude,
    }).catch(() => []);
    const foundCountry = String(reverse?.[0]?.isoCountryCode || '').toUpperCase();
    const foundCity = String(
      reverse?.[0]?.city || reverse?.[0]?.subregion || reverse?.[0]?.district || '',
    ).trim();
    if (foundCountry) {
      geoCountryCode = foundCountry;
      resolved.geoCountryCode = foundCountry;
    }
    if (foundCity) {
      geoCity = foundCity;
      resolved.geoCity = foundCity;
    }
    profileCache.set(authUserId, resolved);
  }

  const timestamp = new Date().toISOString();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

  await profileApi
    .updateProfile(resolved.profileId, {
      geoCountryCode: geoCountryCode || undefined,
      geoCity: geoCity || undefined,
      timezone,
    })
    .catch(() => null);

  const settingsPayload = {
    locationPrecision: approximate ? 'approximate' as const : 'exact' as const,
    lastLatitude: nextCoords.latitude,
    lastLongitude: nextCoords.longitude,
    lastLocationAccuracy: coords.accuracy ?? undefined,
    lastLocationUpdatedAt: timestamp,
  };

  await profileApi.updateProfileSettings(resolved.profileId, settingsPayload).catch(async () => {
    await profileApi.createProfileSettings(resolved.profileId, settingsPayload).catch(() => null);
  });

  lastUploadedAt = now;
  lastUploadedCoords = nextCoords;

  await persistSyncSnapshot({
    latitude: nextCoords.latitude,
    longitude: nextCoords.longitude,
    accuracy: coords.accuracy,
    precision: approximate ? 'approximate' : 'exact',
    timestamp,
    source: 'gps',
  });
}

export async function syncLocationAfterLogin(authUserId: string): Promise<void> {
  const mode = await resolveCurrentPrecision();

  try {
    if (mode === 'off') {
      await pushFallbackLocation(authUserId, mode);
      return;
    }

    const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      await pushFallbackLocation(authUserId, mode);
      return;
    }

    const gpsEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
    if (!gpsEnabled) {
      await pushFallbackLocation(authUserId, mode);
      return;
    }

    const coords = await getBestAvailableCoords(mode);

    if (!coords) {
      await pushFallbackLocation(authUserId, mode);
      return;
    }

    await pushGpsLocation(
      authUserId,
      coords,
      {
        force: true,
        updateCountry: true,
        approximate: mode === 'approximate',
      },
    );
  } catch {
    await pushFallbackLocation(authUserId, mode).catch(() => null);
  }
}

export async function startLiveLocationSync(authUserId: string): Promise<() => void> {
  await stopLiveLocationSync();

  if (!authUserId) return () => {};

  const mode = await resolveCurrentPrecision();
  if (mode === 'off') {
    await pushFallbackLocation(authUserId, mode);
    return () => {};
  }

  const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (!permission?.granted) {
    await pushFallbackLocation(authUserId, mode);
    return () => {};
  }

  const gpsEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
  if (!gpsEnabled) {
    await pushFallbackLocation(authUserId, mode);
    return () => {};
  }

  await syncLocationAfterLogin(authUserId);

  try {
    const watcherAccuracy =
      mode === 'exact' ? Location.Accuracy.High : Location.Accuracy.Balanced;

    liveWatcher = await Location.watchPositionAsync(
      {
        accuracy: watcherAccuracy,
        timeInterval: 15_000,
        distanceInterval: 40,
        mayShowUserSettingsDialog: true,
      },
      (position) => {
        if (!position?.coords) return;
        void resolveCurrentPrecision().then((currentMode) => {
          if (currentMode === 'off') {
            return pushFallbackLocation(authUserId, currentMode);
          }

          return pushGpsLocation(
            authUserId,
            {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy ?? undefined,
            },
            {
              force: false,
              updateCountry: false,
              approximate: currentMode === 'approximate',
            },
          );
        });
      },
    );
  } catch {
    liveWatcher = null;
  }

  liveHeartbeat = setInterval(() => {
    void syncLocationAfterLogin(authUserId);
  }, HEARTBEAT_SYNC_MS);

  liveStopFn = () => {
    if (liveWatcher) {
      liveWatcher.remove();
      liveWatcher = null;
    }
    if (liveHeartbeat) {
      clearInterval(liveHeartbeat);
      liveHeartbeat = null;
    }
    liveStopFn = null;
  };

  return liveStopFn;
}

export async function stopLiveLocationSync(): Promise<void> {
  if (liveStopFn) {
    liveStopFn();
    return;
  }

  if (liveWatcher) {
    liveWatcher.remove();
    liveWatcher = null;
  }
  if (liveHeartbeat) {
    clearInterval(liveHeartbeat);
    liveHeartbeat = null;
  }
}
