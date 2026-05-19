import {
  attachCatalogImages,
  buildCatalogImagesPayload,
  hasCatalogImageMutation,
  mapCatalogImageRecord,
} from '../src/wiki-image.util';

describe('wiki-image.util', () => {
  it('detects image mutation hints', () => {
    expect(hasCatalogImageMutation(null)).toBe(false);
    expect(hasCatalogImageMutation({})).toBe(false);
    expect(hasCatalogImageMutation({ imageUrl: ' https://img/1.png ' })).toBe(true);
    expect(hasCatalogImageMutation({ catalogImages: [] })).toBe(true);
  });

  it('normalizes payload, deduplicates and resolves primary image', () => {
    const payload = buildCatalogImagesPayload({
      primaryImageUrl: 'https://img/1.png',
      thumbnailUrl: 'https://img/thumb.png',
      catalogImages: [
        { url: 'https://img/1.png', isPrimary: false, sortOrder: 5 },
        { url: 'https://img/2.png', sortOrder: 2 },
        { url: '  ', sortOrder: 0 },
      ],
    });

    expect(payload).toHaveLength(2);
    expect(payload[0]).toEqual(expect.objectContaining({ url: 'https://img/1.png', isPrimary: true }));
    expect(payload[1]).toEqual(expect.objectContaining({ url: 'https://img/2.png' }));
  });

  it('builds payload from legacy fields when catalogImages is missing', () => {
    const payload = buildCatalogImagesPayload({
      imageUrl: 'https://legacy/1.png',
      thumbnailUrl: 'https://legacy/thumb.png',
    });

    expect(payload).toEqual([
      expect.objectContaining({
        url: 'https://legacy/1.png',
        thumbnailUrl: 'https://legacy/thumb.png',
        isPrimary: true,
      }),
    ]);
  });

  it('maps catalog image records with mixed key casing', () => {
    const mapped = mapCatalogImageRecord({
      Id: 'abc',
      Url: 'https://img/1.png',
      ThumbnailUrl: 'https://img/t.png',
      SortOrder: 2,
      IsPrimary: true,
    });

    expect(mapped).toEqual(
      expect.objectContaining({
        id: 'abc',
        url: 'https://img/1.png',
        thumbnailUrl: 'https://img/t.png',
        sortOrder: 2,
        isPrimary: true,
      }),
    );
  });

  it('derives images from entity.imageUrl and entity.thumbnailUrl', () => {
    const entity = {
      id: 'collection-1',
      imageUrl: 'https://img/1.png',
      thumbnailUrl: 'https://img/t.png',
    };

    const result = attachCatalogImages(entity) as any;

    expect(result.primaryImageUrl).toBe('https://img/1.png');
    expect(result.imageUrl).toBe('https://img/1.png');
    expect(result.thumbnailUrl).toBe('https://img/t.png');
    expect(result.images).toEqual([
      expect.objectContaining({
        url: 'https://img/1.png',
        thumbnailUrl: 'https://img/t.png',
        isPrimary: true,
        sortOrder: 0,
      }),
    ]);
  });

  it('returns empty images array and null primary when entity has no imageUrl', () => {
    const result = attachCatalogImages({ id: 'x', imageUrl: null, thumbnailUrl: null }) as any;
    expect(result.images).toEqual([]);
    expect(result.primaryImage).toBeNull();
    expect(result.primaryImageUrl).toBeNull();
    expect(result.imageUrl).toBeNull();
  });
});
