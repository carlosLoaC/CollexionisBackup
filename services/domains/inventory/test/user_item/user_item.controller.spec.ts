import { UserItemController } from '../../src/user_item/user_item.controller';

describe('UserItemController', () => {
  const ACTOR_ID = '0d760834-60c5-4de5-b1fb-b371294a7f28';
  const OTHER_ACTOR_ID = 'f7f3cb18-9c48-4bbf-b854-cf959fcb3ea6';

  const serviceMock: any = {
    create: jest.fn(),
    findMarketplace: jest.fn(),
    findById: jest.fn(),
    findByUser: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    getCollectionItemsWithUserData: jest.fn(),
    getUserItemStats: jest.fn(),
    findByStatus: jest.fn(),
    findByItemAndUser: jest.fn(),
    findByCondition: jest.fn(),
    findByAcquisitionType: jest.fn(),
  };

  const req = { headers: { 'x-actor-id': ACTOR_ID } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('creates with actor id and lite mode', async () => {
    const controller = new UserItemController(serviceMock);

    await controller.create(req, { ItemId: 'i1' } as any, '1');
    await controller.create(req, { ItemId: 'i1' } as any, 'true');
    await controller.create(req, { ItemId: 'i1' } as any, '0');

    expect(serviceMock.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ UserId: ACTOR_ID }),
      { lite: true },
    );
    expect(serviceMock.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ UserId: ACTOR_ID }),
      { lite: true },
    );
    expect(serviceMock.create).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ UserId: ACTOR_ID }),
      { lite: false },
    );
  });

  it('parses marketplace and list pagination params', async () => {
    const controller = new UserItemController(serviceMock);

    await controller.getMarketplace('2', '10', 'FOR_SALE');
    await controller.getMarketplace('0', 'nan', 'OWNED');
    await controller.getMarketplace(undefined, undefined, undefined);
    await controller.findByUser(req, ACTOR_ID, 'x', 'nan', undefined, 'c1');

    expect(serviceMock.findMarketplace).toHaveBeenNthCalledWith(1, { page: 2, limit: 10, status: 'FOR_SALE' });
    expect(serviceMock.findMarketplace).toHaveBeenNthCalledWith(2, { page: 0, limit: NaN, status: 'OWNED' });
    expect(serviceMock.findMarketplace).toHaveBeenNthCalledWith(3, { page: undefined, limit: undefined, status: undefined });
    expect(serviceMock.findByUser).toHaveBeenCalledWith(
      ACTOR_ID,
      undefined,
      undefined,
      undefined,
      expect.objectContaining({ page: undefined, limit: undefined, collectionId: 'c1' }),
    );
  });

  it('rejects listing for another user id', async () => {
    const controller = new UserItemController(serviceMock);

    await expect(controller.findByUser(req, OTHER_ACTOR_ID)).rejects.toThrow('Cannot query items for another user');
  });

  it('delegates detail, aggregate and filter endpoints', async () => {
    const controller = new UserItemController(serviceMock);

    await controller.findById('ui1');
    await controller.update(req, 'ui1', { Notes: 'u' } as any);
    await controller.delete(req, 'ui1');
    await controller.getCollectionItemsWithUserDataByActor(req, 'col-1', 'uc-1');
    await controller.getCollectionItemsWithUserData(req, 'col-1', OTHER_ACTOR_ID, 'uc-2');
    await controller.findAllByUser(req, OTHER_ACTOR_ID);
    await controller.getUserStats(req, OTHER_ACTOR_ID);
    await controller.findByStatus('OWNED' as any);
    await controller.findByItemAndUser(req, 'item-1', OTHER_ACTOR_ID);
    await controller.findByCondition('MINT' as any);
    await controller.findByAcquisitionType('PURCHASE' as any);

    expect(serviceMock.findById).toHaveBeenCalledWith('ui1');
    expect(serviceMock.update).toHaveBeenCalledWith('ui1', expect.any(Object), expect.any(String));
    expect(serviceMock.delete).toHaveBeenCalledWith('ui1', expect.any(String));
    expect(serviceMock.getCollectionItemsWithUserData).toHaveBeenCalledWith(ACTOR_ID, 'col-1', 'uc-1');
    expect(serviceMock.getCollectionItemsWithUserData).toHaveBeenCalledWith(ACTOR_ID, 'col-1', 'uc-2');
    expect(serviceMock.getUserItemStats).toHaveBeenCalledWith(ACTOR_ID);
    expect(serviceMock.findByStatus).toHaveBeenCalledWith('OWNED');
    expect(serviceMock.findByItemAndUser).toHaveBeenCalledWith('item-1', ACTOR_ID);
    expect(serviceMock.findByCondition).toHaveBeenCalledWith('MINT');
    expect(serviceMock.findByAcquisitionType).toHaveBeenCalledWith('PURCHASE');
  });
});
