import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { WishlistService } from '../../src/wishlist/wishlist.service';

jest.mock('@collexionis/lib/nestjs', () => ({
  dispatchSystemNotification: jest.fn().mockResolvedValue(undefined),
}));

describe('WishlistService', () => {
  const prismaMock: any = {
    $transaction: jest.fn(),
    actor: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    wishlist: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    tradingOffer: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  };

  const txMock: any = {
    actor: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    wishlist: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: any) => fn(txMock));
  });

  it('returns quota and handles actor not found', async () => {
    const service = new WishlistService(prismaMock);
    prismaMock.actor.findUnique.mockResolvedValueOnce(null);
    await expect(service.getQuota('a1')).rejects.toThrow(NotFoundException);

    prismaMock.actor.findUnique.mockResolvedValueOnce({
      id: 'a1',
      wishlistSlotsLimit: 3,
      wishlistSlotsUsed: 1,
    });

    await expect(service.getQuota('a1')).resolves.toEqual({
      actorId: 'a1',
      limit: 3,
      used: 1,
      remaining: 2,
      unlimited: false,
    });
  });

  it('validates target input and target type', async () => {
    const service = new WishlistService(prismaMock);

    await expect(service.addToWishlist({ actorId: 'a1' })).rejects.toThrow(BadRequestException);
    await expect(service.addToWishlist({ actorId: 'a1', targetId: 'x', targetType: 'invalid' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('enforces actor existence, quota and dedupe on add', async () => {
    const service = new WishlistService(prismaMock);

    txMock.actor.findUnique.mockResolvedValueOnce(null);
    await expect(service.addToWishlist({ actorId: 'a1', targetType: 'item', targetId: 'x1' })).rejects.toThrow(
      NotFoundException,
    );

    txMock.actor.findUnique.mockResolvedValueOnce({ id: 'a1', wishlistSlotsLimit: 1, wishlistSlotsUsed: 1 });
    await expect(service.addToWishlist({ actorId: 'a1', targetType: 'item', targetId: 'x1' })).rejects.toThrow(
      ForbiddenException,
    );

    txMock.actor.findUnique.mockResolvedValueOnce({ id: 'a1', wishlistSlotsLimit: 2, wishlistSlotsUsed: 1 });
    txMock.wishlist.findFirst.mockResolvedValueOnce({ Id: 'w1' });
    await expect(service.addToWishlist({ actorId: 'a1', targetType: 'item', targetId: 'x1' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('creates wishlist entry and increments usage', async () => {
    const service = new WishlistService(prismaMock);
    txMock.actor.findUnique.mockResolvedValueOnce({ id: 'a1', wishlistSlotsLimit: 2, wishlistSlotsUsed: 1 });
    txMock.wishlist.findFirst.mockResolvedValueOnce(null);
    txMock.wishlist.create.mockResolvedValueOnce({ Id: 'w2', ActorId: 'a1' });

    await expect(
      service.addToWishlist({ actorId: 'a1', targetType: 'itemVersion', targetId: 'x2', notes: 'n' }),
    ).resolves.toEqual({ Id: 'w2', ActorId: 'a1' });

    expect(txMock.actor.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { wishlistSlotsUsed: 2 } });
  });

  it('updates tracker config with ownership checks', async () => {
    const service = new WishlistService(prismaMock);
    prismaMock.wishlist.findUnique.mockResolvedValueOnce(null);
    await expect(service.updateTrackerConfig('w1', 'a1', {})).rejects.toThrow(NotFoundException);

    prismaMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a2' });
    await expect(service.updateTrackerConfig('w1', 'a1', {})).rejects.toThrow(ForbiddenException);

    prismaMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a1' });
    prismaMock.wishlist.update.mockResolvedValueOnce({ Id: 'w1', TrackerEnabled: true });

    await expect(
      service.updateTrackerConfig('w1', 'a1', { trackerEnabled: true, trackerMaxPurchaseAmount: 100 }),
    ).resolves.toEqual({ Id: 'w1', TrackerEnabled: true });
  });

  it('processes market activation with duplicate and auto-purchase paths', async () => {
    const service = new WishlistService(prismaMock);

    prismaMock.wishlist.findMany.mockResolvedValueOnce([
      {
        Id: 'w1',
        ActorId: 'a2',
        TargetId: 'target-1',
        TrackerEnabled: true,
        TrackerGeoScope: 'ANYWHERE',
        TrackerAllowAutoPurchase: true,
        TrackerMaxPurchaseAmount: 10,
        actor: { profile: { city: 'Bogota' } },
      },
    ]);
    prismaMock.tradingOffer.findFirst.mockResolvedValueOnce({ Id: 'offer-existing' });

    const duplicateResult = await service.processMarketActivation({
      assetType: 'USER_ITEM',
      assetRecordId: 'asset-1',
      ownerActorId: 'owner-1',
      marketStatus: 'ForSale',
      targetType: 'item',
      targetId: 'target-1',
      price: 8,
      currency: 'usd',
      city: 'Bogota',
    });

    expect(duplicateResult.executed).toEqual([
      {
        wishlistId: 'w1',
        actorId: 'a2',
        action: 'SKIPPED_DUPLICATE',
        offerId: 'offer-existing',
      },
    ]);

    prismaMock.wishlist.findMany.mockResolvedValueOnce([
      {
        Id: 'w2',
        ActorId: 'a3',
        TargetId: 'target-1',
        TrackerEnabled: true,
        TrackerGeoScope: 'ANYWHERE',
        TrackerAllowAutoPurchase: true,
        TrackerMaxPurchaseAmount: 20,
        actor: { profile: { city: 'Bogota' } },
      },
    ]);
    prismaMock.tradingOffer.findFirst.mockResolvedValueOnce(null);
    prismaMock.tradingOffer.create.mockResolvedValueOnce({ Id: 'offer-new' });
    prismaMock.wishlist.update.mockResolvedValue({ Id: 'w2' });

    const autoResult = await service.processMarketActivation({
      assetType: 'USER_ITEM',
      assetRecordId: 'asset-1',
      ownerActorId: 'owner-1',
      marketStatus: 'ForSale',
      targetType: 'item',
      targetId: 'target-1',
      price: 10,
      currency: 'cop',
      city: 'Bogota',
    });

    expect(autoResult.executed).toEqual([
      {
        wishlistId: 'w2',
        actorId: 'a3',
        action: 'AUTO_PURCHASE',
        offerId: 'offer-new',
      },
    ]);
    expect(dispatchSystemNotification).toHaveBeenCalled();
  });

  it('processes fallback match notification path and geo filter skip', async () => {
    const service = new WishlistService(prismaMock);

    prismaMock.wishlist.findMany.mockResolvedValueOnce([
      {
        Id: 'w-city-skip',
        ActorId: 'a2',
        TargetId: 'target-2',
        TrackerEnabled: true,
        TrackerGeoScope: 'SAME_CITY',
        TrackerAllowAutoPurchase: false,
        actor: { profile: { city: 'Medellin' } },
      },
      {
        Id: 'w-notify',
        ActorId: 'a3',
        TargetId: 'target-2',
        TrackerEnabled: true,
        TrackerGeoScope: 'SAME_CITY',
        TrackerAllowAutoPurchase: false,
        actor: { profile: { city: 'Bogota' } },
      },
    ]);
    prismaMock.wishlist.update.mockResolvedValue({});

    const result = await service.processMarketActivation({
      assetType: 'USER_ITEM_VERSION',
      assetRecordId: 'asset-9',
      ownerActorId: 'owner-1',
      marketStatus: 'ForTrade',
      targetType: 'itemVersion',
      targetId: 'target-2',
      city: 'Bogota',
    });

    expect(result.processed).toBe(2);
    expect(result.executed).toEqual([{ wishlistId: 'w-notify', actorId: 'a3', action: 'MATCH_NOTIFIED' }]);
  });

  it('removes with ownership checks and updates notes', async () => {
    const service = new WishlistService(prismaMock);

    txMock.wishlist.findUnique.mockResolvedValueOnce(null);
    await expect(service.removeFromWishlist('w1', 'a1')).rejects.toThrow(NotFoundException);

    txMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a2' });
    await expect(service.removeFromWishlist('w1', 'a1')).rejects.toThrow(ForbiddenException);

    txMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a1' });
    txMock.actor.findUnique.mockResolvedValueOnce({ wishlistSlotsUsed: 1 });
    txMock.wishlist.delete.mockResolvedValueOnce({});
    txMock.actor.update.mockResolvedValueOnce({});
    await expect(service.removeFromWishlist('w1', 'a1')).resolves.toBeUndefined();

    prismaMock.wishlist.findUnique.mockResolvedValueOnce(null);
    await expect(service.updateNotes('w1', 'a1', 'x')).rejects.toThrow(NotFoundException);

    prismaMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a2' });
    await expect(service.updateNotes('w1', 'a1', 'x')).rejects.toThrow(ForbiddenException);

    prismaMock.wishlist.findUnique.mockResolvedValueOnce({ Id: 'w1', ActorId: 'a1' });
    prismaMock.wishlist.update.mockResolvedValueOnce({ Id: 'w1', Notes: 'ok' });
    await expect(service.updateNotes('w1', 'a1', 'ok')).resolves.toEqual({ Id: 'w1', Notes: 'ok' });
  });

  it('supports membership and users-by-target queries', async () => {
    const service = new WishlistService(prismaMock);
    prismaMock.wishlist.findFirst.mockResolvedValueOnce({ Id: 'w1' }).mockResolvedValueOnce(null);
    prismaMock.wishlist.findMany.mockResolvedValueOnce([{ Id: 'w1' }]);

    await expect(service.isInWishlist('a1', 'target-1', 'item')).resolves.toBe(true);
    await expect(service.isInWishlist('a1', 'target-1', 'item')).resolves.toBe(false);
    await expect(service.getUsersWithTargetInWishlist('target-1', 'collection')).resolves.toEqual([{ Id: 'w1' }]);
  });
});
