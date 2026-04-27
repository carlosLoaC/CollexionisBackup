import { ItemVersionController } from '../../src/item_version/item_version.controller';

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

describe('ItemVersionController', () => {
  const itemVersionService = {
    findById: jest.fn(),
    findAll: jest.fn(),
    create: jest.fn(),
    updateWithSuggestionLogic: jest.fn(),
  };

  let controller: ItemVersionController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ItemVersionController(itemVersionService as never);
  });

  it('delegates reads', async () => {
    itemVersionService.findById.mockResolvedValue({ id: 'v1' });
    itemVersionService.findAll.mockResolvedValue([{ id: 'v1' }]);

    await expect(controller.findById('v1')).resolves.toEqual({ id: 'v1' });
    await expect(controller.findByItem('i1')).resolves.toEqual([{ id: 'v1' }]);
  });

  it('delegates create and update', async () => {
    itemVersionService.create.mockResolvedValue({ id: 'v2' });
    itemVersionService.updateWithSuggestionLogic.mockResolvedValue({ id: 'v2', updated: true });
    const req = buildReq(ACTOR_ID);

    await expect(controller.create({ suggestedBy: 'legacy' } as never, req)).resolves.toEqual({ id: 'v2' });
    await expect(controller.update('v2', { version: '2' }, req)).resolves.toEqual({ id: 'v2', updated: true });

    expect(itemVersionService.create).toHaveBeenCalledWith({ suggestedBy: 'legacy' }, ACTOR_ID);
  });
});
