import { CollectionController } from '../../src/collection/collection.controller';

const buildReq = (actorId: string) => {
  const token = [
    Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ activeActorId: actorId })).toString('base64url'),
    'signature',
  ].join('.');

  return {
    headers: {
      authorization: `Bearer ${token}`,
      'x-actor-id': actorId,
    },
  } as any;
};

const ACTOR_ID = '7b8c6649-f023-4332-96c5-2849527efde7';

describe('CollectionController', () => {
  const collectionService = {
    searchWithSimilarity: jest.fn(),
    findByIdWithInventory: jest.fn(),
    getCollectionItemsWithInventory: jest.fn(),
    create: jest.fn(),
    updateWithSuggestionLogic: jest.fn(),
    patchContainerTypeAndMaterialize: jest.fn(),
    patchTotalItemsAndMaterialize: jest.fn(),
    patchNumberingTypeAndMaterialize: jest.fn(),
  };

  let controller: CollectionController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new CollectionController(collectionService as never);
  });

  it('delegates search and reads', async () => {
    collectionService.searchWithSimilarity.mockResolvedValue([{ id: 'c1' }]);
    collectionService.findByIdWithInventory.mockResolvedValue({ id: 'c1' });
    collectionService.getCollectionItemsWithInventory.mockResolvedValue([{ id: 'i1' }]);

    const req = buildReq(ACTOR_ID);
    await expect(controller.searchCollections('nba')).resolves.toEqual([{ id: 'c1' }]);
    await expect(controller.findById('c1', req)).resolves.toEqual({ id: 'c1' });
    await expect(controller.getCollectionItems('c1', req)).resolves.toEqual([{ id: 'i1' }]);
  });

  it('delegates create and patch/update operations', async () => {
    collectionService.create.mockResolvedValue({ id: 'c2' });
    collectionService.updateWithSuggestionLogic.mockResolvedValue({ id: 'c2', updated: true });
    collectionService.patchContainerTypeAndMaterialize.mockResolvedValue({ ok: true });
    collectionService.patchTotalItemsAndMaterialize.mockResolvedValue({ ok: true });
    collectionService.patchNumberingTypeAndMaterialize.mockResolvedValue({ ok: true });

    const req = buildReq(ACTOR_ID);
    await expect(controller.createCollection({ suggestedBy: 'legacy-user' } as never, req)).resolves.toEqual({ id: 'c2' });
    await expect(controller.updateCollection('c2', { name: 'v2' }, req)).resolves.toEqual({ id: 'c2', updated: true });
    await expect(controller.patchContainerType('c2', { containerType: 'BOX' }, req)).resolves.toEqual({ ok: true });
    await expect(controller.patchTotalItems('c2', { totalItems: 120 }, req)).resolves.toEqual({ ok: true });
    await expect(controller.patchNumberingType('c2', { numberingType: 'SERIAL' }, req)).resolves.toEqual({ ok: true });

    expect(collectionService.create).toHaveBeenCalledWith({ suggestedBy: 'legacy-user' }, ACTOR_ID);
    expect(collectionService.patchTotalItemsAndMaterialize).toHaveBeenCalledWith('c2', 120, ACTOR_ID);
  });
});
