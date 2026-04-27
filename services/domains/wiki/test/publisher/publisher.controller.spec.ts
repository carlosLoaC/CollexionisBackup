import { PublisherController } from '../../src/publisher/publisher.controller';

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

describe('PublisherController', () => {
  const publisherService = {
    findAll: jest.fn(),
    search: jest.fn(),
    create: jest.fn(),
  };

  let controller: PublisherController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new PublisherController(publisherService as never);
  });

  it('delegates list and search', async () => {
    publisherService.findAll.mockResolvedValue([{ id: 'p1' }]);
    publisherService.search.mockResolvedValue([{ id: 'p1' }]);

    await expect(controller.getPublishers()).resolves.toEqual([{ id: 'p1' }]);
    await expect(controller.search('panini')).resolves.toEqual([{ id: 'p1' }]);
  });

  it('delegates create', async () => {
    publisherService.create.mockResolvedValue({ id: 'p2' });
    const req = buildReq(ACTOR_ID);

    await expect(controller.create({ name: 'Topps' }, req)).resolves.toEqual({ id: 'p2' });
    expect(publisherService.create).toHaveBeenCalledWith({ name: 'Topps' }, ACTOR_ID);
  });
});
