import { UserItemVersionController } from '../../src/user_item_version/user_item_version.controller';

describe('UserItemVersionController', () => {
  const ACTOR_ID = '0d760834-60c5-4de5-b1fb-b371294a7f28';

  const serviceMock: any = {
    create: jest.fn(),
    findById: jest.fn(),
    findByUser: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    getUserItemVersionStats: jest.fn(),
    findByVersionAndUser: jest.fn(),
    findByStatus: jest.fn(),
    findByCondition: jest.fn(),
    findByAcquisitionType: jest.fn(),
  };

  const req = { headers: { 'x-actor-id': ACTOR_ID } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('creates with actor id and lite mode', async () => {
    const controller = new UserItemVersionController(serviceMock);

    await controller.create(req, { ItemVersionId: 'v1' } as any, 'true');

    expect(serviceMock.create).toHaveBeenCalledWith(
      expect.objectContaining({ UserId: ACTOR_ID }),
      { lite: true },
    );
  });

  it('delegates all retrieval/update/delete endpoints', async () => {
    const controller = new UserItemVersionController(serviceMock);

    await controller.findById('uiv1');
    await controller.findByUser(req, 'other', 'OWNED' as any, 'MINT' as any, 'PURCHASE' as any);
    await controller.update('uiv1', { Notes: 'x' } as any);
    await controller.delete('uiv1');
    await controller.findAllByUser(req, 'other');
    await controller.getUserStats(req, 'other');
    await controller.findByVersionAndUser(req, 'v1', 'other');
    await controller.findByStatus('OWNED' as any);
    await controller.findByCondition('MINT' as any);
    await controller.findByAcquisitionType('PURCHASE' as any);

    expect(serviceMock.findById).toHaveBeenCalledWith('uiv1');
    expect(serviceMock.findByUser).toHaveBeenCalledWith(ACTOR_ID, 'OWNED', 'MINT', 'PURCHASE');
    expect(serviceMock.update).toHaveBeenCalledWith('uiv1', expect.any(Object));
    expect(serviceMock.delete).toHaveBeenCalledWith('uiv1');
    expect(serviceMock.getUserItemVersionStats).toHaveBeenCalledWith(ACTOR_ID);
    expect(serviceMock.findByVersionAndUser).toHaveBeenCalledWith('v1', ACTOR_ID);
    expect(serviceMock.findByStatus).toHaveBeenCalledWith('OWNED');
    expect(serviceMock.findByCondition).toHaveBeenCalledWith('MINT');
    expect(serviceMock.findByAcquisitionType).toHaveBeenCalledWith('PURCHASE');
  });
});
