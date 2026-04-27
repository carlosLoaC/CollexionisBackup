import {
  attachInventoryImages,
  buildInventoryImagesPayload,
  hasInventoryImageMutation,
  mapInventoryImageRecord,
} from '../src/inventory-image.util';

describe('inventory-image.util', () => {
  it('detects whether image mutation is present', () => {
    expect(hasInventoryImageMutation({ inventoryImages: [] })).toBe(true);
    expect(hasInventoryImageMutation({ inventoryPrimaryImageUrl: ' https://img/1.png ' })).toBe(true);
    expect(hasInventoryImageMutation({ inventoryPrimaryImageUrl: '   ' })).toBe(false);
    expect(hasInventoryImageMutation(null)).toBe(false);
  });

  it('builds normalized payload with primary image precedence and de-duplication', () => {
    const payload = buildInventoryImagesPayload({
      inventoryPrimaryImageUrl: 'https://img/primary.png',
      inventoryImages: [
        { url: 'https://img/a.png', sortOrder: 2, isPrimary: false, visibility: 'public' },
        { url: 'https://img/primary.png', sortOrder: 9, isPrimary: false },
        { url: 'https://img/a.png', sortOrder: 1, altText: 'A' },
      ],
    });

    expect(payload[0].url).toBe('https://img/primary.png');
    expect(payload[0].isPrimary).toBe(true);
    expect(payload.find((x) => x.url === 'https://img/a.png')?.altText).toBe('A');
    expect(payload.find((x) => x.url === 'https://img/a.png')?.sortOrder).toBe(1);
  });

  it('creates payload from primary url when inventory images list is empty', () => {
    const payload = buildInventoryImagesPayload({ inventoryPrimaryImageUrl: 'https://img/only.png' });

    expect(payload).toHaveLength(1);
    expect(payload[0]).toEqual(expect.objectContaining({ url: 'https://img/only.png', isPrimary: true }));
  });

  it('maps image record with mixed key casing', () => {
    const mapped = mapInventoryImageRecord({
      Id: 1,
      Url: ' https://img/a.png ',
      SortOrder: -1,
      IsPrimary: 1,
      Visibility: 'private',
      IsShowcase: true,
    });

    expect(mapped).toEqual(
      expect.objectContaining({
        id: '1',
        url: 'https://img/a.png',
        sortOrder: 10000,
        isPrimary: true,
        visibility: 'PRIVATE',
      }),
    );
  });

  it('attaches sorted inventory images and primary info to entity', () => {
    const entity = {
      id: 'e1',
      inventoryImages: [
        { id: '2', url: 'https://img/b.png', sortOrder: 5, isPrimary: false },
        { id: '1', url: 'https://img/a.png', sortOrder: 1, isPrimary: true },
      ],
    };

    const attached = attachInventoryImages(entity) as any;

    expect(attached?.inventoryPrimaryImageUrl).toBe('https://img/a.png');
    expect(attached?.inventoryImages[0].url).toBe('https://img/a.png');
  });
});
