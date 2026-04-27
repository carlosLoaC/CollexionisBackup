import { UserCollectionController } from '../../src/user_collection/user_collection.controller';

describe('UserCollectionController', () => {
  const ACTOR_ID = '0d760834-60c5-4de5-b1fb-b371294a7f28';
  const OTHER_ACTOR_ID = 'f7f3cb18-9c48-4bbf-b854-cf959fcb3ea6';

  const serviceMock: any = {
    create: jest.fn(),
    findById: jest.fn(),
    findByUserAndCollectionMany: jest.fn(),
    findByUser: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    getUserCollectionStats: jest.fn(),
    findByStatus: jest.fn(),
    findByCondition: jest.fn(),
    findByAcquisitionType: jest.fn(),
  };

  const req = { headers: { 'x-actor-id': ACTOR_ID } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('creates with actor id and lite mode', async () => {
    const controller = new UserCollectionController(serviceMock);
    serviceMock.create.mockResolvedValueOnce({ id: 'uc1' });

    const result = await controller.create(req, { CollectionId: 'c1' } as any, 'true');

    expect(serviceMock.create).toHaveBeenCalledWith(
      expect.objectContaining({ UserId: ACTOR_ID }),
      { lite: true },
    );
    expect(result).toEqual({ id: 'uc1' });
  });

  it('routes reads and filters through service', async () => {
    const controller = new UserCollectionController(serviceMock);
    serviceMock.findById.mockResolvedValueOnce({ id: 'x' });
    serviceMock.findByUserAndCollectionMany.mockResolvedValueOnce([{ id: 'y' }]);
    serviceMock.findByUser.mockResolvedValueOnce([{ id: 'z' }]);

    await expect(controller.findById('id-1')).resolves.toEqual({ id: 'x' });
    await expect(controller.findByUser(req, ACTOR_ID, 'c1')).resolves.toEqual([{ id: 'y' }]);
    await expect(controller.findByUser(req, ACTOR_ID)).resolves.toEqual([{ id: 'z' }]);
  });

  it('rejects reads for another user id', async () => {
    const controller = new UserCollectionController(serviceMock);

    await expect(controller.findByUser(req, OTHER_ACTOR_ID)).rejects.toThrow('Cannot query collections for another user');
    await expect(controller.findAllByUser(req, OTHER_ACTOR_ID)).rejects.toThrow('Cannot query collections for another user');
    await expect(controller.getUserStats(req, OTHER_ACTOR_ID)).rejects.toThrow('Cannot query stats for another user');
  });

  it('delegates mutation and stats endpoints', async () => {
    const controller = new UserCollectionController(serviceMock);

    await controller.update(req, 'id-2', { Notes: 'n' } as any);
    await controller.delete(req, 'id-2');
    await controller.findAllByUser(req, ACTOR_ID);
    await controller.getUserStats(req, ACTOR_ID);
    await controller.findByStatus('OWNED' as any);
    await controller.findByCondition('MINT' as any);
    await controller.findByAcquisitionType('PURCHASE' as any);

    expect(serviceMock.update).toHaveBeenCalledWith('id-2', expect.any(Object), expect.any(String));
    expect(serviceMock.delete).toHaveBeenCalledWith('id-2', expect.any(String));
    expect(serviceMock.findByUser).toHaveBeenCalledWith(ACTOR_ID);
    expect(serviceMock.getUserCollectionStats).toHaveBeenCalledWith(ACTOR_ID);
    expect(serviceMock.findByStatus).toHaveBeenCalledWith('OWNED');
    expect(serviceMock.findByCondition).toHaveBeenCalledWith('MINT');
    expect(serviceMock.findByAcquisitionType).toHaveBeenCalledWith('PURCHASE');
  });
});
