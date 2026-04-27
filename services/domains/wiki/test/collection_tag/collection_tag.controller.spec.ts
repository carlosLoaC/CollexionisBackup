import { CollectionTagController } from '../../src/collection_tag/collection_tag.controller';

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

describe('CollectionTagController', () => {
  const collectionTagService = {
    findAll: jest.fn(),
    search: jest.fn(),
    create: jest.fn(),
  };

  let controller: CollectionTagController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new CollectionTagController(collectionTagService as never);
  });

  it('delegates list/search', async () => {
    collectionTagService.findAll.mockResolvedValue([{ id: 'tag1' }]);
    collectionTagService.search.mockResolvedValue([{ id: 'tag1' }]);

    await expect(controller.getAll()).resolves.toEqual([{ id: 'tag1' }]);
    await expect(controller.search('rookie', 'ct1')).resolves.toEqual([{ id: 'tag1' }]);
    expect(collectionTagService.search).toHaveBeenCalledWith('rookie', 'ct1');
  });

  it('delegates create', async () => {
    collectionTagService.create.mockResolvedValue({ id: 'tag2' });
    const req = buildReq(ACTOR_ID);

    await expect(controller.create({ name: 'Rookie' }, req)).resolves.toEqual({ id: 'tag2' });
    expect(collectionTagService.create).toHaveBeenCalledWith({ name: 'Rookie' }, ACTOR_ID);
  });
});
