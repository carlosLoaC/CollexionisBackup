import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OffersService } from '../../src/offers/offers.service';

jest.mock('@collexionis/lib/nestjs', () => ({
  dispatchSystemNotification: jest.fn().mockResolvedValue(undefined),
}));

describe('OffersService', () => {
  const fromUserId = '11111111-1111-1111-1111-111111111111';
  const toUserId = '22222222-2222-2222-2222-222222222222';

  const prismaMock: any = {
    $transaction: jest.fn(),
    tradingOffer: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      groupBy: jest.fn(),
    },
    tradingTransaction: {
      findUnique: jest.fn(),
    },
    userCollection: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    userItem: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    userItemVersion: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const txMock: any = {
    tradingOffer: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const transactionsServiceMock: any = {
    createFromAcceptedOfferTx: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: any) => fn(txMock));
    prismaMock.tradingOffer.findMany.mockResolvedValue([]);
    prismaMock.userCollection.findMany.mockResolvedValue([]);
    prismaMock.userItem.findMany.mockResolvedValue([]);
    prismaMock.userItemVersion.findMany.mockResolvedValue([]);
  });

  it('validates input for createOffer', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    await expect(
      service.createOffer({
        fromUserId: 'bad-id',
        toUserId,
        userItemId: 'target-1',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId: 'bad-id',
        userItemId: 'target-1',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId: fromUserId,
        userItemId: 'target-1',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects when target asset is missing or owned by different user', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce(null);
    prismaMock.userItem.findFirst.mockResolvedValueOnce(null);
    prismaMock.userItemVersion.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userItemId: 'target-1',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-2',
      UserId: '33333333-3333-3333-3333-333333333333',
      CollectionId: 'c1',
      Status: 'ForSale',
      PricePaid: 100,
      Currency: 'USD',
      CurrentEstimatedValue: 120,
      collection: { rarity: 'rare' },
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-2',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces offer-type specific business rules', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.userCollection.findFirst.mockResolvedValue({
      Id: 'target-3',
      UserId: toUserId,
      CollectionId: 'c1',
      Status: 'ForTrade',
      PricePaid: 100,
      Currency: 'USD',
      CurrentEstimatedValue: 120,
      collection: { rarity: 'rare' },
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-3',
        offerType: 'PURCHASE',
      } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValue({
      Id: 'target-4',
      UserId: toUserId,
      CollectionId: 'c1',
      Status: 'ForTrade',
      PricePaid: 100,
      Currency: 'USD',
      CurrentEstimatedValue: 120,
      collection: { rarity: 'rare' },
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-4',
        offerType: 'EXCHANGE',
      } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValue({
      Id: 'target-5',
      UserId: toUserId,
      CollectionId: 'c1',
      Status: 'ForAuction',
      PricePaid: 100,
      Currency: 'USD',
      CurrentEstimatedValue: 120,
      collection: { rarity: 'rare' },
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-5',
        offerType: 'BID',
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates purchase offer with auto-accept and pending transaction notifications', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-6',
      UserId: toUserId,
      CollectionId: 'c6',
      Status: 'ForSale',
      PricePaid: 110,
      Currency: 'USD',
      CurrentEstimatedValue: 125,
      collection: { rarity: 'rare' },
    });

    txMock.tradingOffer.create.mockResolvedValueOnce({
      Id: 'offer-1',
      FromUserId: fromUserId,
      ToUserId: toUserId,
      UserCollectionId: 'target-6',
      UserItemId: null,
      UserItemVersionId: null,
      OfferType: 'PURCHASE',
      OfferedUserItemIds: [],
      OfferedAmount: 125,
      Currency: 'USD',
      Status: 'ACCEPTED',
    });

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({
      UserCollectionId: 'target-6',
      UserItemId: null,
      UserItemVersionId: null,
      OfferedUserItemIds: [],
    });
    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce({ Id: 'tx-1' });

    const result = await service.createOffer({
      fromUserId,
      toUserId,
      userCollectionId: 'target-6',
      offerType: 'PURCHASE',
    } as any);

    expect(result).toEqual(expect.objectContaining({ Id: 'offer-1', Status: 'ACCEPTED' }));
    expect(transactionsServiceMock.createFromAcceptedOfferTx).toHaveBeenCalled();
    expect(dispatchSystemNotification).toHaveBeenCalledTimes(3);
  });

  it('gets offer by id with ownership enforcement', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce(null);
    await expect(service.getOfferById('offer-x', fromUserId)).rejects.toThrow(NotFoundException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({
      Id: 'offer-y',
      FromUserId: toUserId,
      ToUserId: '44444444-4444-4444-4444-444444444444',
    });
    await expect(service.getOfferById('offer-y', fromUserId)).rejects.toThrow(ForbiddenException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({
      Id: 'offer-z',
      FromUserId: fromUserId,
      ToUserId: toUserId,
    });
    await expect(service.getOfferById('offer-z', fromUserId)).resolves.toEqual(
      expect.objectContaining({ Id: 'offer-z' }),
    );
  });

  it('responds to offer and creates transaction on accepted response', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    txMock.tradingOffer.findUnique.mockResolvedValueOnce({
      Id: 'offer-2',
      ToUserId: toUserId,
      FromUserId: fromUserId,
      Status: 'PENDING',
      OfferType: 'EXCHANGE',
    });
    txMock.tradingOffer.update.mockResolvedValueOnce({
      Id: 'offer-2',
      ToUserId: toUserId,
      FromUserId: fromUserId,
      Status: 'ACCEPTED',
      OfferType: 'EXCHANGE',
      UserCollectionId: null,
      UserItemId: null,
      UserItemVersionId: null,
      OfferedUserItemIds: [],
    });

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({
      UserCollectionId: null,
      UserItemId: null,
      UserItemVersionId: null,
      OfferedUserItemIds: [],
    });
    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce({ Id: 'tx-2' });

    await expect(
      service.respondToOffer('offer-2', toUserId, { status: 'ACCEPTED', responseMessage: 'ok' }),
    ).resolves.toEqual(expect.objectContaining({ Status: 'ACCEPTED' }));

    expect(transactionsServiceMock.createFromAcceptedOfferTx).toHaveBeenCalled();
  });

  it('validates respond and cancel constraints', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    txMock.tradingOffer.findUnique.mockResolvedValueOnce(null);
    await expect(service.respondToOffer('offer-3', toUserId, { status: 'ACCEPTED' })).rejects.toThrow(NotFoundException);

    txMock.tradingOffer.findUnique.mockResolvedValueOnce({
      Id: 'offer-3',
      ToUserId: fromUserId,
      Status: 'PENDING',
    });
    await expect(service.respondToOffer('offer-3', toUserId, { status: 'ACCEPTED' })).rejects.toThrow(ForbiddenException);

    txMock.tradingOffer.findUnique.mockResolvedValueOnce({
      Id: 'offer-3',
      ToUserId: toUserId,
      Status: 'ACCEPTED',
    });
    await expect(service.respondToOffer('offer-3', toUserId, { status: 'ACCEPTED' })).rejects.toThrow(BadRequestException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce(null);
    await expect(service.cancelOffer('offer-c', fromUserId)).rejects.toThrow(NotFoundException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({ Id: 'offer-c', FromUserId: toUserId, Status: 'PENDING' });
    await expect(service.cancelOffer('offer-c', fromUserId)).rejects.toThrow(ForbiddenException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({ Id: 'offer-c', FromUserId: fromUserId, Status: 'ACCEPTED' });
    await expect(service.cancelOffer('offer-c', fromUserId)).rejects.toThrow(BadRequestException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({ Id: 'offer-c', FromUserId: fromUserId, Status: 'PENDING' });
    prismaMock.tradingOffer.update.mockResolvedValueOnce({ Id: 'offer-c', Status: 'CANCELLED' });
    await expect(service.cancelOffer('offer-c', fromUserId)).resolves.toEqual(
      expect.objectContaining({ Status: 'CANCELLED' }),
    );
  });

  it('returns my offers, received offers and stats', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.tradingOffer.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    prismaMock.tradingOffer.groupBy.mockResolvedValueOnce([{ Status: 'PENDING', _count: 1 }]).mockResolvedValueOnce([
      { Status: 'ACCEPTED', _count: 2 },
    ]);

    await expect(service.getMyOffers(fromUserId)).resolves.toEqual([]);
    await expect(service.getOffersReceived(toUserId)).resolves.toEqual([]);
    await expect(service.getOfferStats(fromUserId)).resolves.toEqual({
      sent: [{ Status: 'PENDING', _count: 1 }],
      received: [{ Status: 'ACCEPTED', _count: 2 }],
    });
  });

  it('validates offered assets in exchange flow and rejects committed assets', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-ex-1',
      UserId: toUserId,
      CollectionId: 'c6',
      Status: 'ForTrade',
      PricePaid: 110,
      Currency: 'USD',
      CurrentEstimatedValue: 125,
      collection: { rarity: 'rare' },
    });
    prismaMock.userCollection.findFirst.mockResolvedValueOnce(null);
    prismaMock.userItem.findFirst.mockResolvedValueOnce(null);
    prismaMock.userItemVersion.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-ex-1',
        offerType: 'EXCHANGE',
        offeredUserItemIds: ['offered-1'],
      } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-ex-2',
      UserId: toUserId,
      CollectionId: 'c6',
      Status: 'ForTrade',
      PricePaid: 110,
      Currency: 'USD',
      CurrentEstimatedValue: 125,
      collection: { rarity: 'rare' },
    });
    prismaMock.userCollection.findFirst.mockResolvedValueOnce(null);
    prismaMock.userItem.findFirst.mockResolvedValueOnce({
      Id: 'offered-2',
      UserId: fromUserId,
      ItemId: 'i-2',
      Status: 'Active',
      PricePaid: 50,
      Currency: 'USD',
      CurrentEstimatedValue: 70,
      item: { collectionId: 'c6', rarity: 'rare' },
    });
    prismaMock.tradingOffer.findMany.mockResolvedValueOnce([{ OfferedUserItemIds: ['offered-2'] }]);

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-ex-2',
        offerType: 'EXCHANGE',
        offeredUserItemIds: ['offered-2'],
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates pending bid offer and validates bid requires money or assets', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-bid-1',
      UserId: toUserId,
      CollectionId: 'c9',
      Status: 'ForAuction',
      PricePaid: 110,
      Currency: 'USD',
      CurrentEstimatedValue: 125,
      collection: { rarity: 'epic' },
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-bid-1',
        offerType: 'BID',
      } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({
      Id: 'target-bid-2',
      UserId: toUserId,
      CollectionId: 'c9',
      Status: 'ForAuction',
      PricePaid: 110,
      Currency: 'USD',
      CurrentEstimatedValue: 125,
      collection: { rarity: 'epic' },
    });
    txMock.tradingOffer.create.mockResolvedValueOnce({
      Id: 'offer-bid',
      FromUserId: fromUserId,
      ToUserId: toUserId,
      UserCollectionId: 'target-bid-2',
      UserItemId: null,
      UserItemVersionId: null,
      OfferType: 'BID',
      OfferedUserItemIds: [],
      OfferedAmount: 10,
      Currency: 'USD',
      Status: 'PENDING',
    });

    await expect(
      service.createOffer({
        fromUserId,
        toUserId,
        userCollectionId: 'target-bid-2',
        offerType: 'BID',
        offeredAmount: 10,
      } as any),
    ).resolves.toEqual(expect.objectContaining({ Id: 'offer-bid', Status: 'PENDING' }));
  });

  it('covers purchase terms, rarity ranking, and offer item summaries', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock) as any;

    expect(service.resolvePurchaseTerms({
      valuationCurrency: 'usd',
      valuationCandidates: [null, '0', '42.5'],
    })).toEqual({ amount: 42.5, currency: 'USD' });
    expect(service.resolvePurchaseTerms({
      valuationCurrency: 'bad-currency',
      valuationCandidates: [null, 'NaN', 0],
    })).toEqual({ currency: 'USD' });

    expect(service.getRarityRank(undefined)).toBe(0);
    expect(service.getRarityRank('Common')).toBe(1);
    expect(service.getRarityRank('poco comun')).toBe(2);
    expect(service.getRarityRank('RARA')).toBe(3);
    expect(service.getRarityRank('ultra rare')).toBe(4);
    expect(service.getRarityRank('Épica')).toBe(5);
    expect(service.getRarityRank('legendaria')).toBe(6);
    expect(service.getRarityRank('mitica')).toBe(7);
    expect(service.getRarityRank('super legend drop')).toBe(6);
    expect(service.getRarityRank('totally unknown')).toBe(0);

    const detailMap = new Map([
      ['target-1', { type: 'collection', name: 'Album Mundial' }],
      ['offer-1', { type: 'item', name: 'Messi', itemNumber: '10' }],
      ['offer-2', { type: 'itemVersion', name: 'Edicion Oro', itemNumber: '10A' }],
      ['offer-3', { type: 'item', name: 'Escudo' }],
    ]);
    jest.spyOn(service, 'getAssetDetailsMapByRecordIds').mockResolvedValue(detailMap);

    await expect(service.buildOfferItemsSummary({
      targetRecordId: 'target-1',
      offeredRecordIds: ['offer-1', 'offer-2', 'offer-3'],
    })).resolves.toBe('objetivo Album Mundial · oferta #10 Messi, #10A Edicion Oro…');
    await expect(service.buildOfferItemsSummary({
      targetRecordId: 'target-1',
      offeredRecordIds: [],
    })).resolves.toBe('objetivo Album Mundial');
    await expect(service.buildOfferItemsSummary({
      offeredRecordIds: ['offer-3'],
    })).resolves.toBe('oferta Escudo');
  });

  it('validates offer type compatibility with target status', () => {
    const service = new OffersService(prismaMock, transactionsServiceMock) as any;

    expect(() => service.assertOfferTypeCompatibleWithTarget('PURCHASE', 'Trading')).toThrow(BadRequestException);
    expect(() => service.assertOfferTypeCompatibleWithTarget('PURCHASE', 'ForTrade')).toThrow('PURCHASE offers require target status ForSale');
    expect(() => service.assertOfferTypeCompatibleWithTarget('EXCHANGE', 'ForSale')).toThrow('EXCHANGE offers require target status ForTrade');
    expect(() => service.assertOfferTypeCompatibleWithTarget('BID', 'ForSale')).toThrow('BID offers require target status ForAuction');
    expect(() => service.assertOfferTypeCompatibleWithTarget('PURCHASE', 'ForSale')).not.toThrow();
  });

  it('decides exchange auto-accept only for same-collection equal-or-better rarity assets', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock) as any;

    await expect(
      service.shouldAutoAccept(
        { offerType: 'PURCHASE', offeredUserItemIds: [] },
        { status: 'ForSale', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(true);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'BID', offeredUserItemIds: ['x'] },
        { status: 'ForAuction', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: [] },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['x'] },
        { status: 'ForSale', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['x'] },
        { status: 'ForTrade', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['x'] },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'unknown' },
      ),
    ).resolves.toBe(false);

    jest.spyOn(service, 'resolveAssetByRecordId').mockResolvedValueOnce(null);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['bad-id'], fromUserId },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'rare' },
      ),
    ).rejects.toThrow(BadRequestException);

    jest.spyOn(service, 'resolveAssetByRecordId')
      .mockResolvedValueOnce({ collectionId: 'other-collection', rarity: 'legendary' })
      .mockResolvedValueOnce({ collectionId: 'c1', rarity: 'common' })
      .mockResolvedValueOnce({ collectionId: 'c1', rarity: 'legendary' });

    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['o1'], fromUserId },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['o2'], fromUserId },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(false);
    await expect(
      service.shouldAutoAccept(
        { offerType: 'EXCHANGE', offeredUserItemIds: ['o3'], fromUserId },
        { status: 'ForTrade', collectionId: 'c1', rarity: 'rare' },
      ),
    ).resolves.toBe(true);
  });

  it('enriches sent and received offers with target details, offered details, and combined value', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock);
    const offer = {
      Id: 'offer-enriched',
      FromUserId: fromUserId,
      ToUserId: toUserId,
      UserCollectionId: 'rec-c',
      UserItemId: null,
      UserItemVersionId: null,
      OfferedUserItemIds: ['rec-i', 'rec-v'],
      OfferedAmount: 15,
      Status: 'PENDING',
    } as any;

    prismaMock.tradingOffer.findMany.mockResolvedValueOnce([offer]).mockResolvedValueOnce([offer]);
    prismaMock.userCollection.findMany.mockResolvedValue([
      {
        Id: 'rec-c',
        Nickname: 'Album copy',
        Condition: 'Mint',
        CurrentEstimatedValue: 120,
        PricePaid: 100,
        Currency: 'USD',
        collection: {
          name: 'Album Mundial',
          imageUrl: 'https://img/album.png',
          thumbnailUrl: null,
          rarity: 'Epic',
          collectionTag: { name: 'FIFA' },
        },
      },
    ]);
    prismaMock.userItem.findMany.mockResolvedValue([
      {
        Id: 'rec-i',
        Nickname: 'Messi copy',
        Condition: 'NearMint',
        CurrentEstimatedValue: 40,
        PricePaid: 35,
        Currency: 'USD',
        item: {
          name: 'Messi',
          number: '10',
          imageUrl: 'https://img/messi.png',
          rarity: 'Rare',
          collection: { name: 'Album Mundial', collectionTag: { name: 'FIFA' } },
        },
      },
    ]);
    prismaMock.userItemVersion.findMany.mockResolvedValue([
      {
        Id: 'rec-v',
        Nickname: 'Gold copy',
        Condition: 'Mint',
        CurrentEstimatedValue: 70,
        PricePaid: 60,
        Currency: 'USD',
        itemVersion: {
          versionName: 'Edicion Oro',
          imageUrl: 'https://img/gold.png',
          rarity: 'Legendary',
          item: {
            number: '10A',
            name: 'Messi',
            imageUrl: 'https://img/base.png',
            rarity: 'Epic',
            collection: { name: 'Album Mundial', collectionTag: { name: 'FIFA' } },
          },
        },
      },
    ]);

    const sent = await service.getMyOffers(fromUserId);
    const received = await service.getOffersReceived(toUserId);

    expect(sent[0]).toEqual(
      expect.objectContaining({
        targetDetail: expect.objectContaining({ type: 'collection', name: 'Album Mundial' }),
        offeredDetails: [
          expect.objectContaining({ type: 'item', itemNumber: '10' }),
          expect.objectContaining({ type: 'itemVersion', itemNumber: '10A' }),
        ],
        totalOfferedValue: 125,
      }),
    );
    expect(received[0].targetDetail).toEqual(expect.objectContaining({ type: 'collection', recordId: 'rec-c' }));
  });

  it('covers internal validation and notification helpers for offered assets', async () => {
    const service = new OffersService(prismaMock, transactionsServiceMock) as any;

    await expect(service.dispatchMarketNotification({ recipientIds: [], type: 'OFFER_RECEIVED', title: 'noop' })).resolves.toBeUndefined();
    expect(dispatchSystemNotification).not.toHaveBeenCalled();

    jest.spyOn(service, 'resolveAssetByRecordId').mockResolvedValueOnce(null);
    await expect(service.assertOfferedAssetsOwnedByUser(['asset-1'], fromUserId)).rejects.toThrow(BadRequestException);

    prismaMock.tradingOffer.findMany.mockResolvedValueOnce([{ OfferedUserItemIds: ['asset-2'] }]);
    await expect(service.assertOfferedAssetsNotCommitted(['asset-2'], fromUserId)).rejects.toThrow(BadRequestException);

    prismaMock.tradingOffer.findUnique.mockResolvedValueOnce({
      UserCollectionId: 'rec-c',
      UserItemId: null,
      UserItemVersionId: null,
      OfferedUserItemIds: ['rec-i'],
    });
    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce({ Id: 'tx-99' });
    jest.spyOn(service, 'buildOfferItemsSummary').mockResolvedValueOnce('objetivo Album Mundial · oferta #10 Messi');

    await service.notifyTransactionPendingFromOffer('offer-99', fromUserId, toUserId);

    expect(dispatchSystemNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientIds: [fromUserId, toUserId],
        title: 'Transacción pendiente de confirmación',
        actionUrl: '/trading/transactions/tx-99',
      }),
      expect.any(Object),
    );
  });
});
