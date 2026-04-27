import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GiftsService } from '../../src/gifts/gifts.service';

describe('GiftsService', () => {
  const prismaMock: any = {
    friendship: {
      findFirst: jest.fn(),
    },
    tradingGift: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      groupBy: jest.fn(),
    },
  };

  const userA = '11111111-1111-1111-1111-111111111111';
  const userB = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('validates sendGift input and friendship', async () => {
    const service = new GiftsService(prismaMock);

    await expect(
      service.sendGift({
        userId: userA,
        recipientId: userA,
        assetType: 'USER_ITEM',
        assetRecordId: 'item-1',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.sendGift({
        userId: userA,
        recipientId: userB,
        assetType: undefined as any,
        assetRecordId: '',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.sendGift({
        userId: userA,
        recipientId: userB,
        assetType: 'WRONG_TYPE' as any,
        assetRecordId: 'x',
      }),
    ).rejects.toThrow(BadRequestException);

    prismaMock.friendship.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.sendGift({
        userId: userA,
        recipientId: userB,
        assetType: 'USER_COLLECTION',
        assetRecordId: 'col-1',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates gift when users are friends', async () => {
    const service = new GiftsService(prismaMock);

    prismaMock.friendship.findFirst.mockResolvedValueOnce({ Id: 'f1' });
    prismaMock.tradingGift.create.mockResolvedValueOnce({ Id: 'g1', Status: 'PENDING' });

    await expect(
      service.sendGift({
        userId: userA,
        recipientId: userB,
        message: 'regalo',
        assetType: 'USER_ITEM',
        assetRecordId: 'item-1',
      }),
    ).resolves.toEqual(expect.objectContaining({ Id: 'g1', Status: 'PENDING' }));
  });

  it('gets sent and received gifts', async () => {
    const service = new GiftsService(prismaMock);

    prismaMock.tradingGift.findMany.mockResolvedValueOnce([{ Id: 'g-sent' }]).mockResolvedValueOnce([{ Id: 'g-recv' }]);

    await expect(service.getGiftsSent(userA)).resolves.toEqual([{ Id: 'g-sent' }]);
    await expect(service.getGiftsReceived(userA)).resolves.toEqual([{ Id: 'g-recv' }]);
  });

  it('responds to gift with ownership and pending checks', async () => {
    const service = new GiftsService(prismaMock);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce(null);
    await expect(service.respondToGift('g1', userA, { status: 'ACCEPTED' })).rejects.toThrow(NotFoundException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', ToUserId: userB, Status: 'PENDING' });
    await expect(service.respondToGift('g1', userA, { status: 'ACCEPTED' })).rejects.toThrow(ForbiddenException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', ToUserId: userA, Status: 'ACCEPTED' });
    await expect(service.respondToGift('g1', userA, { status: 'ACCEPTED' })).rejects.toThrow(BadRequestException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', ToUserId: userA, Status: 'PENDING' });
    prismaMock.tradingGift.update.mockResolvedValueOnce({ Id: 'g1', Status: 'REJECTED', Message: 'no' });

    await expect(service.respondToGift('g1', userA, { status: 'REJECTED', message: 'no' })).resolves.toEqual(
      expect.objectContaining({ Status: 'REJECTED' }),
    );
  });

  it('cancels gift with sender and pending checks', async () => {
    const service = new GiftsService(prismaMock);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce(null);
    await expect(service.cancelGift('g1', userA)).rejects.toThrow(NotFoundException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', FromUserId: userB, Status: 'PENDING' });
    await expect(service.cancelGift('g1', userA)).rejects.toThrow(ForbiddenException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', FromUserId: userA, Status: 'ACCEPTED' });
    await expect(service.cancelGift('g1', userA)).rejects.toThrow(BadRequestException);

    prismaMock.tradingGift.findUnique.mockResolvedValueOnce({ Id: 'g1', FromUserId: userA, Status: 'PENDING' });
    prismaMock.tradingGift.delete.mockResolvedValueOnce({});

    await expect(service.cancelGift('g1', userA)).resolves.toBeUndefined();
  });

  it('returns grouped gift stats', async () => {
    const service = new GiftsService(prismaMock);

    prismaMock.tradingGift.groupBy.mockResolvedValueOnce([{ Status: 'PENDING', _count: 1 }]).mockResolvedValueOnce([
      { Status: 'ACCEPTED', _count: 2 },
    ]);

    await expect(service.getGiftStats(userA)).resolves.toEqual({
      sent: [{ Status: 'PENDING', _count: 1 }],
      received: [{ Status: 'ACCEPTED', _count: 2 }],
    });
  });
});
