import { Injectable } from '@nestjs/common';
import { City, Country, State } from 'country-state-city';
import { PrismaService } from '../prisma.service';

type PlaceType = 'mall' | 'public_space' | 'park' | 'library' | 'stadium' | 'market';

type Place = {
  id: string;
  name: string;
  type: PlaceType;
  countryCode: string;
  stateCode: string;
  cityName: string;
  latitude: number;
  longitude: number;
  isSponsored?: boolean;
  sponsorLabel?: string | null;
  source?: 'seed' | 'public_meeting_place';
};

@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly places: Place[] = [
    {
      id: 'co-bogota-andino',
      name: 'Centro Comercial Andino',
      type: 'mall',
      countryCode: 'CO',
      stateCode: 'DC',
      cityName: 'Bogota',
      latitude: 4.666093,
      longitude: -74.053886,
    },
    {
      id: 'co-bogota-simon-bolivar',
      name: 'Parque Simon Bolivar',
      type: 'park',
      countryCode: 'CO',
      stateCode: 'DC',
      cityName: 'Bogota',
      latitude: 4.658282,
      longitude: -74.09362,
    },
    {
      id: 'co-medellin-unicentro',
      name: 'Unicentro Medellin',
      type: 'mall',
      countryCode: 'CO',
      stateCode: 'ANT',
      cityName: 'Medellin',
      latitude: 6.240878,
      longitude: -75.585183,
    },
    {
      id: 'co-medellin-pies-descalzos',
      name: 'Parque de los Pies Descalzos',
      type: 'public_space',
      countryCode: 'CO',
      stateCode: 'ANT',
      cityName: 'Medellin',
      latitude: 6.244203,
      longitude: -75.579266,
    },
  ];

  private geoSnapshotAt = new Date().toISOString();

  getCountries() {
    return Country.getAllCountries().map((country) => ({
      isoCode: country.isoCode,
      name: country.name,
      phoneCode: country.phonecode,
      currency: country.currency,
      flag: country.flag,
    }));
  }

  getRegions(countryCode: string) {
    return State.getStatesOfCountry(countryCode.toUpperCase()).map((state) => ({
      countryCode: state.countryCode,
      stateCode: state.isoCode,
      name: state.name,
      latitude: state.latitude,
      longitude: state.longitude,
    }));
  }

  getCities(countryCode: string, stateCode: string) {
    return City.getCitiesOfState(countryCode.toUpperCase(), stateCode.toUpperCase()).map((city) => ({
      name: city.name,
      countryCode: city.countryCode,
      stateCode: city.stateCode,
      latitude: city.latitude,
      longitude: city.longitude,
    }));
  }

  searchPlaces(params: {
    city?: string;
    countryCode?: string;
    stateCode?: string;
    type?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }) {
    return this.searchPlacesInternal(params);
  }

  async searchPlacesInternal(params: {
    city?: string;
    countryCode?: string;
    stateCode?: string;
    type?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }) {
    const city = params.city?.toLowerCase();
    const type = params.type?.toLowerCase();
    const countryCode = params.countryCode?.toUpperCase();
    const stateCode = params.stateCode?.toUpperCase();
    const hasCoords = Number.isFinite(params.lat) && Number.isFinite(params.lng);
    const radiusKm = Number.isFinite(params.radiusKm) ? Number(params.radiusKm) : 10;

    const curated = this.places.filter((place) => {
      if (city && place.cityName.toLowerCase() !== city) return false;
      if (countryCode && place.countryCode !== countryCode) return false;
      if (stateCode && place.stateCode !== stateCode) return false;
      if (type && place.type !== type) return false;

      if (hasCoords) {
        const distance = this.haversineKm(
          Number(params.lat),
          Number(params.lng),
          place.latitude,
          place.longitude,
        );
        return distance <= radiusKm;
      }

      return true;
    });

    const includePublicMeetingPlaces = !type || type === 'public_space';
    const dbPlaces = includePublicMeetingPlaces
      ? await this.loadPublicMeetingPlaces({
          city,
          hasCoords,
          lat: Number(params.lat),
          lng: Number(params.lng),
          radiusKm,
        })
      : [];

    const mergedMap = new Map<string, Place>();
    for (const place of curated) {
      mergedMap.set(place.id, place);
    }
    for (const place of dbPlaces) {
      mergedMap.set(place.id, place);
    }

    const items = Array.from(mergedMap.values()).sort((a, b) => {
      const sponsoredDiff = Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
      if (sponsoredDiff !== 0) return sponsoredDiff;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });

    return {
      total: items.length,
      lastSyncedAt: this.geoSnapshotAt,
      items,
    };
  }

  async getMeetupPlaces(params: {
    lat1: number;
    lng1: number;
    lat2: number;
    lng2: number;
    radiusKm?: number;
  }) {
    const midLat = (params.lat1 + params.lat2) / 2;
    const midLng = (params.lng1 + params.lng2) / 2;
    const radiusKm = Number.isFinite(params.radiusKm) ? Number(params.radiusKm) : 5;

    const curatedItems = this.places
      .map((place) => ({
        ...place,
        distanceKm: this.haversineKm(midLat, midLng, place.latitude, place.longitude),
        distanceFromUser1Km: this.haversineKm(params.lat1, params.lng1, place.latitude, place.longitude),
        distanceFromUser2Km: this.haversineKm(params.lat2, params.lng2, place.latitude, place.longitude),
      }))
      .filter((place) => place.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const publicMeetingPlaces = await this.loadPublicMeetingPlaces({
      hasCoords: true,
      lat: midLat,
      lng: midLng,
      radiusKm,
    });

    const dbItems = publicMeetingPlaces
      .map((place) => ({
        ...place,
        distanceKm: this.haversineKm(midLat, midLng, place.latitude, place.longitude),
        distanceFromUser1Km: this.haversineKm(params.lat1, params.lng1, place.latitude, place.longitude),
        distanceFromUser2Km: this.haversineKm(params.lat2, params.lng2, place.latitude, place.longitude),
      }))
      .filter((place) => place.distanceKm <= radiusKm);

    const items = [...curatedItems, ...dbItems].sort((a, b) => {
      const sponsoredDiff = Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
      if (sponsoredDiff !== 0) return sponsoredDiff;
      return a.distanceKm - b.distanceKm;
    });

    return {
      midpoint: { lat: midLat, lng: midLng },
      radiusKm,
      total: items.length,
      items,
    };
  }

  async getBootstrap(city?: string) {
    const places = await this.searchPlacesInternal({ city });
    return {
      city: city || null,
      lastSyncedAt: this.geoSnapshotAt,
      map: {
        provider: 'OpenStreetMap',
        mode: 'offline-first',
        refreshPolicy: 'monthly',
      },
      places: places.items,
    };
  }

  markSynced() {
    this.geoSnapshotAt = new Date().toISOString();
  }

  private async loadPublicMeetingPlaces(params: {
    city?: string;
    hasCoords: boolean;
    lat?: number;
    lng?: number;
    radiusKm: number;
  }): Promise<Place[]> {
    const rows = await this.prisma.publicMeetingPlace.findMany({
      where: {
        IsActive: true,
        ...(params.city
          ? {
              City: {
                contains: params.city,
                mode: 'insensitive',
              },
            }
          : {}),
      },
      orderBy: [{ IsSponsored: 'desc' }, { Name: 'asc' }],
      take: 400,
    });

    const mapped = rows.reduce<Place[]>((acc, row) => {
        const latitude = row.Latitude !== null ? Number(row.Latitude) : null;
        const longitude = row.Longitude !== null ? Number(row.Longitude) : null;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          return acc;
        }

        acc.push({
          id: `pmp-${row.Id}`,
          name: row.Name,
          type: 'public_space' as const,
          countryCode: 'XX',
          stateCode: 'NA',
          cityName: row.City,
          latitude: Number(latitude),
          longitude: Number(longitude),
          isSponsored: row.IsSponsored,
          sponsorLabel: row.SponsorLabel,
          source: 'public_meeting_place' as const,
        });

        return acc;
      }, []);

    if (!params.hasCoords || !Number.isFinite(params.lat) || !Number.isFinite(params.lng)) {
      return mapped;
    }

    return mapped.filter((place) => {
      const distance = this.haversineKm(Number(params.lat), Number(params.lng), place.latitude, place.longitude);
      return distance <= params.radiusKm;
    });
  }

  private haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
    const toRad = (deg: number) => deg * (Math.PI / 180);
    const earthKm = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthKm * c;
  }
}
