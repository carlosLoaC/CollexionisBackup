import { GeoController } from './geo.controller';

describe('GeoController', () => {
  const geoServiceMock: any = {
    getCountries: jest.fn(),
    getRegions: jest.fn(),
    getCities: jest.fn(),
    searchPlacesInternal: jest.fn(),
    getMeetupPlaces: jest.fn(),
    getBootstrap: jest.fn(),
  };
  const languageServiceMock: any = {
    getBootstrapDictionary: jest.fn(),
  };
  const currencyServiceMock: any = {
    getDailyRates: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('delegates countries/regions/cities and parses numeric place filters', async () => {
    const controller = new GeoController(geoServiceMock, languageServiceMock, currencyServiceMock);
    geoServiceMock.getCountries.mockResolvedValueOnce([{ code: 'CO' }]);
    geoServiceMock.getRegions.mockResolvedValueOnce([{ code: 'DC' }]);
    geoServiceMock.getCities.mockResolvedValueOnce([{ name: 'Bogota' }]);
    geoServiceMock.searchPlacesInternal.mockResolvedValueOnce([{ id: 'p1' }]);

    await expect(controller.getCountries()).resolves.toEqual([{ code: 'CO' }]);
    await expect(controller.getRegions({ countryCode: 'CO' } as any)).resolves.toEqual([{ code: 'DC' }]);
    await expect(controller.getCities({ countryCode: 'CO', stateCode: 'DC' } as any)).resolves.toEqual([{ name: 'Bogota' }]);
    await expect(
      controller.getPlaces({ city: 'Bogota', lat: '4.6', lng: '-74.0', radiusKm: '8' } as any),
    ).resolves.toEqual([{ id: 'p1' }]);

    expect(geoServiceMock.searchPlacesInternal).toHaveBeenCalledWith(
      expect.objectContaining({ lat: 4.6, lng: -74, radiusKm: 8 }),
    );
  });

  it('handles meetup places and bootstrap payload composition', async () => {
    const controller = new GeoController(geoServiceMock, languageServiceMock, currencyServiceMock);
    geoServiceMock.getMeetupPlaces.mockResolvedValueOnce([{ id: 'm1' }]);
    languageServiceMock.getBootstrapDictionary.mockReturnValueOnce({ common: { hello: 'Hola' } });
    currencyServiceMock.getDailyRates.mockReturnValueOnce({ COP: 1, USD: 4200 });
    geoServiceMock.getBootstrap.mockResolvedValueOnce({ city: 'Bogota' });

    await expect(
      controller.getMeetupPlaces({ lat1: '4.5', lng1: '-74.1', lat2: '4.7', lng2: '-74.2', radiusKm: '3' } as any),
    ).resolves.toEqual([{ id: 'm1' }]);

    await expect(controller.getBootstrap({ city: 'Bogota', language: 'es' } as any)).resolves.toEqual({
      language: { common: { hello: 'Hola' } },
      currency: { COP: 1, USD: 4200 },
      geo: { city: 'Bogota' },
    });

    await controller.getBootstrap({ city: 'Medellin' } as any);
    expect(languageServiceMock.getBootstrapDictionary).toHaveBeenCalledWith('es');
  });
});
