import { ItemController } from '../../src/item/item.controller';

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

describe('ItemController', () => {
  const itemService = {
    findAll: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    updateWithSuggestionLogic: jest.fn(),
  };

  let controller: ItemController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ItemController(itemService as never);
  });

  it('delegates find methods', async () => {
    itemService.findAll.mockResolvedValue([{ id: 'i1' }]);
    itemService.findById.mockResolvedValue({ id: 'i1' });

    await expect(controller.findAll('c1')).resolves.toEqual([{ id: 'i1' }]);
    await expect(controller.findById('i1')).resolves.toEqual({ id: 'i1' });
  });

  it('delegates create and update', async () => {
    itemService.create.mockResolvedValue({ id: 'i2' });
    itemService.updateWithSuggestionLogic.mockResolvedValue({ id: 'i2', updated: true });
    const req = buildReq(ACTOR_ID);

    await expect(controller.create({ suggestedBy: 'legacy' }, req)).resolves.toEqual({ id: 'i2' });
    await expect(controller.update('i2', { name: 'new' }, req)).resolves.toEqual({ id: 'i2', updated: true });

    expect(itemService.create).toHaveBeenCalledWith({ suggestedBy: 'legacy' }, ACTOR_ID);
  });
});
