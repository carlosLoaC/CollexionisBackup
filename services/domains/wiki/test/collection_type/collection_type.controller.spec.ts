import { CollectionTypeController } from '../../src/collection_type/collection_type.controller';

const ACTOR_ID = '7b8c6649-f023-4332-96c5-2849527efde7';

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

describe('CollectionTypeController', () => {
  const collectionTypeService = {
    findAll: jest.fn(),
    search: jest.fn(),
    create: jest.fn(),
  };

  let controller: CollectionTypeController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new CollectionTypeController(collectionTypeService as never);
  });

  it('delegates list/search', async () => {
    collectionTypeService.findAll.mockResolvedValue([{ id: 'ct1' }]);
    collectionTypeService.search.mockResolvedValue([{ id: 'ct1' }]);

    await expect(controller.getAll()).resolves.toEqual([{ id: 'ct1' }]);
    await expect(controller.search('album')).resolves.toEqual([{ id: 'ct1' }]);
  });

  it('delegates create', async () => {
    collectionTypeService.create.mockResolvedValue({ id: 'ct2' });
    const req = buildReq(ACTOR_ID);

    await expect(controller.create({ name: 'Album' }, req)).resolves.toEqual({ id: 'ct2' });
    expect(collectionTypeService.create).toHaveBeenCalledWith({ name: 'Album' }, ACTOR_ID);
  });
});
