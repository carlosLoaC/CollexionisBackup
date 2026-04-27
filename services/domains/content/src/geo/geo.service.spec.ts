import { GeoService } from './geo.service';

function makePrisma(rows: unknown[] = []) {
  return {
    publicMeetingPlace: {
      findMany: jest.fn().mockResolvedValue(rows),
    },
  };
}

describe('GeoService', () => {
  let service: GeoService;

  beforeEach(() => {
    service = new GeoService(makePrisma() as any);
  });

  // ─── getCountries ────────────────────────────────────────────────────────

  describe('getCountries', () => {
    it('returns a non-empty list with isoCode and name', () => {
      const countries = service.getCountries();
      expect(countries.length).toBeGreaterThan(100);
      const co = countries.find((c) => c.isoCode === 'CO');
      expect(co).toBeDefined();
      expect(co?.name).toMatch(/Colombia/i);
    });
  });

  // ─── getRegions ──────────────────────────────────────────────────────────

  describe('getRegions', () => {
    it('returns states for Colombia', () => {
      const regions = service.getRegions('CO');
      expect(regions.length).toBeGreaterThan(20);
      expect(regions[0]).toHaveProperty('stateCode');
      expect(regions[0]).toHaveProperty('name');
    });

    it('normalises countryCode to uppercase', () => {
      const lower = service.getRegions('co');
      const upper = service.getRegions('CO');
      expect(lower.length).toBe(upper.length);
    });
  });

  // ─── getCities ───────────────────────────────────────────────────────────

  describe('getCities', () => {
    it('returns cities for Bogotá department (DC)', () => {
      const cities = service.getCities('CO', 'DC');
      expect(cities.length).toBeGreaterThan(0);
    });
  });

  // ─── searchPlacesInternal — curated filtering ────────────────────────────

  describe('searchPlacesInternal', () => {
    it('returns all 4 curated places when no filter is applied', async () => {
      const result = await service.searchPlacesInternal({});
      expect(result.total).toBe(4);
    });

    it('filters by city name (case-insensitive)', async () => {
      const result = await service.searchPlacesInternal({ city: 'bogota' });
      expect(result.total).toBe(2);
      result.items.forEach((p) => expect(p.cityName.toLowerCase()).toBe('bogota'));
    });

    it('filters by countryCode', async () => {
      const result = await service.searchPlacesInternal({ countryCode: 'CO' });
      expect(result.total).toBe(4);
    });

    it('filters by type=mall returns only malls', async () => {
      const result = await service.searchPlacesInternal({ type: 'mall' });
      expect(result.total).toBe(2);
      result.items.forEach((p) => expect(p.type).toBe('mall'));
    });

    it('filters by geo radius: exact place coordinate returns that place only', async () => {
      // Andino coordinates → distance = 0 km, should be included within radius=1km
      const result = await service.searchPlacesInternal({
        lat: 4.666093,
        lng: -74.053886,
        radiusKm: 1,
      });
      expect(result.items.some((p) => p.id === 'co-bogota-andino')).toBe(true);
      // Medellín places are ~200km away — must NOT appear
      expect(result.items.some((p) => p.cityName.toLowerCase() === 'medellin')).toBe(false);
    });

    it('merges DB public meeting places by id without duplication', async () => {
      const dbRow = {
        Id: 'db-001',
        Name: 'Plaza Central',
        City: 'bogota',
        Latitude: 4.66,
        Longitude: -74.07,
        IsActive: true,
        IsSponsored: false,
        SponsorLabel: null,
      };
      const svc = new GeoService(makePrisma([dbRow]) as any);
      const result = await svc.searchPlacesInternal({ city: 'bogota' });
      // 2 curated Bogotá places + 1 from DB
      expect(result.total).toBe(3);
      expect(result.items.some((p) => p.id === 'pmp-db-001')).toBe(true);
    });

    it('skips DB rows with null/non-finite coordinates', async () => {
      const badRow = {
        Id: 'db-bad',
        Name: 'Broken Place',
        City: 'bogota',
        Latitude: null,
        Longitude: null,
        IsActive: true,
        IsSponsored: false,
        SponsorLabel: null,
      };
      const svc = new GeoService(makePrisma([badRow]) as any);
      const result = await svc.searchPlacesInternal({ city: 'bogota' });
      // Only the 2 curated Bogotá places — bad DB row silently dropped
      expect(result.total).toBe(2);
    });
  });

  // ─── getMeetupPlaces ─────────────────────────────────────────────────────

  describe('getMeetupPlaces', () => {
    it('computes correct midpoint between two Bogotá coordinates', async () => {
      const lat1 = 4.666093;
      const lng1 = -74.053886;
      const lat2 = 4.658282;
      const lng2 = -74.09362;
      const result = await service.getMeetupPlaces({ lat1, lng1, lat2, lng2, radiusKm: 3 });

      expect(result.midpoint.lat).toBeCloseTo((lat1 + lat2) / 2, 5);
      expect(result.midpoint.lng).toBeCloseTo((lng1 + lng2) / 2, 5);
      expect(result.radiusKm).toBe(3);
    });

    it('returns curated Bogotá places within 3km of midpoint', async () => {
      const result = await service.getMeetupPlaces({
        lat1: 4.666093,
        lng1: -74.053886,
        lat2: 4.658282,
        lng2: -74.09362,
        radiusKm: 3,
      });
      // Both Bogotá curated places are ~2.2km from the midpoint
      expect(result.total).toBe(2);
      result.items.forEach((p) => expect(p).toHaveProperty('distanceKm'));
      result.items.forEach((p) => expect((p as any).distanceKm).toBeLessThanOrEqual(3));
    });

    it('sorts sponsored places first', async () => {
      const sponsoredRow = {
        Id: 'sp-001',
        Name: 'Sponsored Mall',
        City: 'bogota',
        Latitude: 4.662,
        Longitude: -74.073,
        IsActive: true,
        IsSponsored: true,
        SponsorLabel: 'Sponsor Co.',
      };
      const svc = new GeoService(makePrisma([sponsoredRow]) as any);
      const result = await svc.getMeetupPlaces({
        lat1: 4.666093,
        lng1: -74.053886,
        lat2: 4.658282,
        lng2: -74.09362,
        radiusKm: 3,
      });
      expect((result.items[0] as any).isSponsored).toBe(true);
    });

    it('defaults radiusKm to 5 when omitted', async () => {
      const result = await service.getMeetupPlaces({
        lat1: 4.666093,
        lng1: -74.053886,
        lat2: 4.658282,
        lng2: -74.09362,
      });
      expect(result.radiusKm).toBe(5);
    });
  });
});
