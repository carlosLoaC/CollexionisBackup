import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TransactionsService } from '../../src/transactions/transactions.service';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';

jest.mock('@collexionis/lib/nestjs', () => ({
  dispatchSystemNotification: jest.fn().mockResolvedValue(undefined),
}));

describe('TransactionsService', () => {
  const userA = '11111111-1111-1111-1111-111111111111';
  const userB = '22222222-2222-2222-2222-222222222222';

  const prismaMock: any = {
    $transaction: jest.fn(),
    profile: {
      findFirst: jest.fn(),
    },
    tradingTransaction: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    tradingTransfer: {
      findMany: jest.fn(),
    },
    tradingDispute: {
      findMany: jest.fn(),
    },
    tradingTransactionGuideThread: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    tradingTransactionGuideMessage: {
      create: jest.fn(),
    },
    publicMeetingPlace: {
      findMany: jest.fn(),
    },
    userCollection: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    userItem: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    userItemVersion: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
  };

  const txMock: any = {
    tradingTransaction: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    tradingTransfer: {
      updateMany: jest.fn(),
      findMany: jest.fn(),
      createMany: jest.fn(),
    },
    tradingDispute: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    userCollection: {
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    userItem: {
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    userItemVersion: {
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    tradingOffer: {
      update: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: any) => fn(txMock));
    prismaMock.profile.findFirst.mockResolvedValue(null);
    prismaMock.userCollection.findMany.mockResolvedValue([]);
    prismaMock.userItem.findMany.mockResolvedValue([]);
    prismaMock.userItemVersion.findMany.mockResolvedValue([]);
    txMock.tradingDispute.findFirst.mockResolvedValue(null);
    txMock.tradingTransaction.update.mockResolvedValue({
      Id: 'tx-default',
      Status: 'PENDING_CONFIRMATION',
      ItemId: null,
      ItemVersionId: null,
      CollectionId: null,
    });
  });

  it('gets all transactions and disputes', async () => {
    const service = new TransactionsService(prismaMock);
    prismaMock.tradingTransaction.findMany.mockResolvedValueOnce([{ Id: 't1' }]);
    prismaMock.tradingDispute.findMany.mockResolvedValueOnce([{ Id: 'd1' }]);

    await expect(service.getAllTransactions()).resolves.toEqual([{ Id: 't1' }]);
    await expect(service.getAllDisputes()).resolves.toEqual([{ Id: 'd1' }]);
  });

  it('gets my transactions/transfers/disputes with aliases', async () => {
    const service = new TransactionsService(prismaMock);
    prismaMock.profile.findFirst.mockResolvedValueOnce({ id: 'actor-a', authUserId: userA });
    prismaMock.tradingTransaction.findMany.mockResolvedValueOnce([
      { Id: 't1', InitiatorUserId: userA, CounterpartyUserId: userB, transfers: [] },
    ]);

    prismaMock.profile.findFirst.mockResolvedValueOnce({ id: 'actor-a', authUserId: userA });
    prismaMock.tradingTransfer.findMany.mockResolvedValueOnce([{ Id: 'tr1', AssetRecordId: 'x' }]);

    prismaMock.profile.findFirst.mockResolvedValueOnce({ id: 'actor-a', authUserId: userA });
    prismaMock.tradingDispute.findMany.mockResolvedValueOnce([{ Id: 'd1' }]);

    await expect(service.getMyTransactions(userA)).resolves.toEqual([
      expect.objectContaining({ Id: 't1', viewerPerspective: 'sender' }),
    ]);
    await expect(service.getMyTransfers(userA)).resolves.toEqual([
      expect.objectContaining({ Id: 'tr1' }),
    ]);
    await expect(service.getMyDisputes(userA)).resolves.toEqual([{ Id: 'd1' }]);
  });

  it('guards getTransactionById access', async () => {
    const service = new TransactionsService(prismaMock);

    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(service.getTransactionById('t1', userA)).rejects.toThrow(NotFoundException);

    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't1',
      InitiatorUserId: userB,
      CounterpartyUserId: '33333333-3333-3333-3333-333333333333',
    });
    await expect(service.getTransactionById('t1', userA)).rejects.toThrow(ForbiddenException);

    prismaMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't1',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
    });
    await expect(service.getTransactionById('t1', userA)).resolves.toEqual(expect.objectContaining({ Id: 't1' }));
  });

  it('creates guide thread when missing and validates guide answers', async () => {
    const service = new TransactionsService(prismaMock);

    prismaMock.tradingTransaction.findUnique
      .mockResolvedValueOnce({ Id: 't2', InitiatorUserId: userA, CounterpartyUserId: userB })
      .mockResolvedValueOnce({ InitiatorUserId: userA, CounterpartyUserId: userB });

    prismaMock.tradingTransactionGuideThread.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ Id: 'thread-1', TransactionId: 't2', messages: [] })
      .mockResolvedValueOnce({ Id: 'thread-1', TransactionId: 't2', messages: [] });

    prismaMock.tradingTransactionGuideThread.create.mockResolvedValueOnce({ Id: 'thread-1' });
    prismaMock.tradingTransactionGuideMessage.create
      .mockResolvedValueOnce({ Id: 'msg-init' })
      .mockResolvedValueOnce({ Id: 'msg-selection' });

    await expect(service.getTransactionGuide('t2', userA)).resolves.toEqual(
      expect.objectContaining({ Id: 'thread-1' }),
    );

    await expect(
      service.answerTransactionGuide('t2', userA, {
        stepKey: 'MEETING_DATE',
        value: 'not-a-date',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('lists meeting places', async () => {
    const service = new TransactionsService(prismaMock);
    prismaMock.publicMeetingPlace.findMany.mockResolvedValueOnce([{ Id: 'm1' }]);
    await expect(service.listMeetingPlaces('Bogota', 'North')).resolves.toEqual([{ Id: 'm1' }]);
  });

  it('validates cancel transaction constraints', async () => {
    const service = new TransactionsService(prismaMock);

    await expect(service.cancelTransaction('t3', userA, '')).rejects.toThrow(BadRequestException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(service.cancelTransaction('t3', userA, 'x')).rejects.toThrow(NotFoundException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't3',
      InitiatorUserId: userB,
      CounterpartyUserId: '44444444-4444-4444-4444-444444444444',
      Status: 'PENDING_CONFIRMATION',
      transfers: [],
    });
    await expect(service.cancelTransaction('t3', userA, 'x')).rejects.toThrow(ForbiddenException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't3',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      Status: 'COMPLETED',
      transfers: [],
    });
    await expect(service.cancelTransaction('t3', userA, 'x')).rejects.toThrow(BadRequestException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't3',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      Status: 'PENDING_CONFIRMATION',
      transfers: [{ Status: 'COMPLETED' }],
    });
    await expect(service.cancelTransaction('t3', userA, 'x')).rejects.toThrow(BadRequestException);
  });

  it('validates open dispute constraints and existing-open shortcut', async () => {
    const service = new TransactionsService(prismaMock);

    await expect(service.openDispute('t4', userA, '')).rejects.toThrow(BadRequestException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(service.openDispute('t4', userA, 'reason')).rejects.toThrow(NotFoundException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't4',
      InitiatorUserId: userB,
      CounterpartyUserId: '44444444-4444-4444-4444-444444444444',
      Status: 'PENDING_CONFIRMATION',
    });
    await expect(service.openDispute('t4', userA, 'reason')).rejects.toThrow(ForbiddenException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't4',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      Status: 'CANCELLED',
    });
    await expect(service.openDispute('t4', userA, 'reason')).rejects.toThrow(BadRequestException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't4',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      Status: 'PENDING_CONFIRMATION',
    });
    txMock.tradingDispute.findFirst.mockResolvedValueOnce({ Id: 'd-existing', Status: 'OPEN' });

    await expect(service.openDispute('t4', userA, 'reason')).resolves.toEqual(
      expect.objectContaining({ Id: 'd-existing' }),
    );
  });

  it('validates dispute resolution constraints', async () => {
    const service = new TransactionsService(prismaMock);

    txMock.tradingDispute.findUnique.mockResolvedValueOnce(null);
    await expect(service.resolveDispute('d1', userA, 'RESUME')).rejects.toThrow(NotFoundException);

    txMock.tradingDispute.findUnique.mockResolvedValueOnce({ Id: 'd1', Status: 'RESOLVED', TransactionId: 't1' });
    await expect(service.resolveDispute('d1', userA, 'RESUME')).rejects.toThrow(BadRequestException);

    txMock.tradingDispute.findUnique.mockResolvedValueOnce({ Id: 'd1', Status: 'OPEN', TransactionId: 't1' });
    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 't1',
      InitiatorUserId: userB,
      CounterpartyUserId: '44444444-4444-4444-4444-444444444444',
      transfers: [],
      Status: 'DISPUTED',
    });
    await expect(service.resolveDispute('d1', userA, 'RESUME')).rejects.toThrow(ForbiddenException);

    txMock.tradingDispute.findUnique.mockResolvedValueOnce({ Id: 'd2', Status: 'OPEN', TransactionId: 't2' });
    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(service.resolveDisputeAsSystem('d2', userA, 'RESUME')).rejects.toThrow(NotFoundException);
  });

  it('creates transaction from accepted offer and handles existing/non-accepted constraints', async () => {
    const service = new TransactionsService(prismaMock);
    const offer = {
      Id: 'offer-1',
      OfferType: 'PURCHASE',
      Status: 'ACCEPTED',
      FromUserId: userA,
      ToUserId: userB,
      OfferedUserItemIds: [],
    } as any;

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({ Id: 'existing-tx' });
    await expect(service.createFromAcceptedOfferTx(txMock, offer, true)).resolves.toEqual({ Id: 'existing-tx' });

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.createFromAcceptedOfferTx(txMock, { ...offer, Status: 'PENDING' } as any, true),
    ).rejects.toThrow(BadRequestException);

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.createFromAcceptedOfferTx(txMock, { ...offer, OfferType: 'GIFT' } as any, true),
    ).rejects.toThrow(BadRequestException);

    jest.spyOn(service as any, 'buildTransferInputsFromOfferTx').mockResolvedValueOnce([
      {
        assetType: 'USER_ITEM',
        assetRecordId: 'asset-1',
        fromUserId: userB,
        toUserId: userA,
        previousStatus: 'ForSale',
      },
    ]);
    jest.spyOn(service as any, 'lockAssetForTradingTx').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'createPendingReceivingPlaceholdersTx').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'getTransactionSnapshotTx').mockResolvedValueOnce({ Id: 'tx-new' });

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce(null);
    txMock.tradingTransaction.create.mockResolvedValueOnce({ Id: 'tx-new' });

    await expect(service.createFromAcceptedOfferTx(txMock, offer, false)).resolves.toEqual({ Id: 'tx-new' });
  });

  it('confirms transaction and completes when both sides are confirmed', async () => {
    const service = new TransactionsService(prismaMock);

    jest.spyOn(service as any, 'resolveUserAliases').mockResolvedValue([userA]);
    jest.spyOn(service as any, 'buildTransferInputsFromOfferTx').mockResolvedValue([
      {
        assetType: 'USER_ITEM',
        assetRecordId: 'asset-1',
        fromUserId: userB,
        toUserId: userA,
        previousStatus: 'ForSale',
      },
    ]);
    jest.spyOn(service as any, 'executeTransferTx').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'getTransactionSnapshotTx').mockResolvedValue({ Id: 'tx-confirmed' });

    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 'tx-1',
      OfferId: 'offer-1',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      Status: 'PENDING_CONFIRMATION',
      InitiatorConfirmedAt: null,
      CounterpartyConfirmedAt: new Date(),
      offer: { Id: 'offer-1', OfferType: 'PURCHASE', OfferedUserItemIds: [] },
      transfers: [],
      Type: 'PURCHASE',
    });

    txMock.tradingTransaction.update
      .mockResolvedValueOnce({
        Id: 'tx-1',
        OfferId: 'offer-1',
        InitiatorUserId: userA,
        CounterpartyUserId: userB,
        Status: 'PENDING_CONFIRMATION',
        InitiatorConfirmedAt: new Date(),
        CounterpartyConfirmedAt: new Date(),
        offer: { Id: 'offer-1', OfferType: 'PURCHASE', OfferedUserItemIds: [] },
        transfers: [],
        Type: 'PURCHASE',
      })
      .mockResolvedValueOnce({
        Id: 'tx-1',
      });

    await expect(service.confirmTransaction('tx-1', userA)).resolves.toEqual({ Id: 'tx-confirmed' });
    expect(txMock.tradingTransfer.createMany).toHaveBeenCalled();
  });

  it('resolves disputes with resume/reject flows', async () => {
    const service = new TransactionsService(prismaMock);

    jest.spyOn(service as any, 'resolveUserAliases').mockResolvedValue([userA]);
    jest.spyOn(service as any, 'getTransactionSnapshotTx').mockResolvedValue({ Id: 'tx-2' });

    txMock.tradingDispute.findUnique.mockResolvedValueOnce({ Id: 'd-resume', Status: 'OPEN', TransactionId: 'tx-2' });
    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 'tx-2',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      transfers: [],
      Status: 'DISPUTED',
    });

    await expect(service.resolveDispute('d-resume', userA, 'RESUME', 'ok')).resolves.toEqual({ Id: 'tx-2' });

    txMock.tradingDispute.findUnique.mockResolvedValueOnce({ Id: 'd-reject', Status: 'OPEN', TransactionId: 'tx-3' });
    txMock.tradingTransaction.findUnique.mockResolvedValueOnce({
      Id: 'tx-3',
      InitiatorUserId: userA,
      CounterpartyUserId: userB,
      transfers: [],
      Status: 'DISPUTED',
    });

    await expect(service.resolveDispute('d-reject', userA, 'REJECT', 'x')).resolves.toEqual({ Id: 'tx-2' });
  });

  it('enriches transactions and transfers with resolved asset details', async () => {
    const service = new TransactionsService(prismaMock);

    prismaMock.userCollection.findMany.mockResolvedValue([
      {
        Id: 'rec-c',
        Nickname: 'Album copy',
        Condition: 'Mint',
        CurrentEstimatedValue: 120,
        PricePaid: 100,
        Currency: 'USD',
        collection: {
          name: 'Album',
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
        Nickname: 'Sticker copy',
        Condition: 'NearMint',
        CurrentEstimatedValue: 35,
        PricePaid: 30,
        Currency: 'USD',
        item: {
          name: 'Sticker 10',
          number: '10',
          imageUrl: 'https://img/item.png',
          rarity: 'Rare',
          collection: { name: 'Album', collectionTag: { name: 'FIFA' } },
        },
      },
    ]);
    prismaMock.userItemVersion.findMany.mockResolvedValue([
      {
        Id: 'rec-v',
        Nickname: 'Parallel',
        Condition: 'Mint',
        CurrentEstimatedValue: 80,
        PricePaid: 70,
        Currency: 'USD',
        itemVersion: {
          versionName: 'Parallel Gold',
          imageUrl: 'https://img/version.png',
          rarity: 'Legendary',
          item: {
            number: '22',
            name: 'Sticker 22',
            imageUrl: 'https://img/base.png',
            rarity: 'Epic',
            collection: { name: 'Album', collectionTag: { name: 'NFL' } },
          },
        },
      },
    ]);

    const transactions = await (service as any).enrichTransactionsWithAssetDetails([
      {
        Id: 'tx-1',
        offer: {
          UserCollectionId: 'rec-c',
          UserItemId: null,
          UserItemVersionId: null,
          OfferedUserItemIds: ['rec-i'],
        },
        transfers: [{ AssetRecordId: 'rec-v' }],
      },
    ]);
    const transfers = await (service as any).enrichTransfersWithAssetDetails([
      {
        Id: 'tr-1',
        AssetRecordId: 'rec-i',
        transaction: {
          offer: {
            UserCollectionId: null,
            UserItemId: null,
            UserItemVersionId: 'rec-v',
            OfferedUserItemIds: ['rec-c'],
          },
        },
      },
    ]);

    expect(transactions[0].offerTargetDetail).toEqual(expect.objectContaining({ type: 'collection', name: 'Album' }));
    expect(transactions[0].offeredDetails).toEqual([expect.objectContaining({ type: 'item', itemNumber: '10' })]);
    expect(transactions[0].transfers[0].assetDetail).toEqual(
      expect.objectContaining({ type: 'itemVersion', name: 'Parallel Gold' }),
    );

    expect(transfers[0].assetDetail).toEqual(expect.objectContaining({ type: 'item', recordId: 'rec-i' }));
    expect(transfers[0].offerTargetDetail).toEqual(
      expect.objectContaining({ type: 'itemVersion', recordId: 'rec-v' }),
    );
    expect(transfers[0].offeredDetails).toEqual([expect.objectContaining({ type: 'collection', recordId: 'rec-c' })]);
  });

  it('builds transfer inputs, resolves assets, and validates missing exchange assets', async () => {
    const service = new TransactionsService(prismaMock);
    const tx = {
      userCollection: {
        findFirst: jest.fn()
          .mockResolvedValueOnce({ Id: 'target-c', UserId: userB, Status: 'ForTrade' })
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null),
      },
      userItem: {
        findFirst: jest.fn()
          .mockResolvedValueOnce({ Id: 'offered-item', UserId: userA, Status: 'Active' })
          .mockResolvedValueOnce(null),
      },
      userItemVersion: {
        findFirst: jest.fn()
          .mockResolvedValueOnce({ Id: 'offered-version', UserId: userA, Status: 'ForAuction' })
          .mockResolvedValueOnce({ Id: 'offered-version', UserId: userA, Status: 'ForAuction' }),
      },
    } as any;

    const transfers = await (service as any).buildTransferInputsFromOfferTx(tx, {
      UserCollectionId: 'target-c',
      UserItemId: null,
      UserItemVersionId: null,
      ToUserId: userB,
      FromUserId: userA,
      OfferType: 'EXCHANGE',
      OfferedUserItemIds: ['offered-item'],
    });

    expect(transfers).toEqual([
      expect.objectContaining({ assetType: 'USER_COLLECTION', assetRecordId: 'target-c', fromUserId: userB, toUserId: userA }),
      expect.objectContaining({ assetType: 'USER_ITEM', assetRecordId: 'offered-item', fromUserId: userA, toUserId: userB }),
    ]);

    await expect(
      (service as any).buildTransferInputsFromOfferTx(tx, {
        UserCollectionId: 'target-c',
        UserItemId: null,
        UserItemVersionId: null,
        ToUserId: userB,
        FromUserId: userA,
        OfferType: 'EXCHANGE',
        OfferedUserItemIds: [],
      }),
    ).rejects.toThrow(BadRequestException);

    await expect((service as any).resolveAssetByRecordId(tx, 'offered-version', userA)).resolves.toEqual(
      expect.objectContaining({ assetType: 'USER_ITEM_VERSION', assetRecordId: 'offered-version' }),
    );
    await expect((service as any).resolveAssetByRecordId(tx, 'missing-asset', userA)).resolves.toBeNull();
  });

  it('locks and restores asset statuses for all asset types', async () => {
    const service = new TransactionsService(prismaMock);
    const tx = {
      userCollection: { update: jest.fn() },
      userItem: { update: jest.fn() },
      userItemVersion: { update: jest.fn() },
    } as any;

    await (service as any).lockAssetForTradingTx(tx, 'USER_COLLECTION', 'c-1');
    await (service as any).lockAssetForTradingTx(tx, 'USER_ITEM', 'i-1');
    await (service as any).lockAssetForTradingTx(tx, 'USER_ITEM_VERSION', 'v-1');
    await (service as any).restoreAssetStatusTx(tx, 'USER_COLLECTION', 'c-1', 'ForSale');
    await (service as any).restoreAssetStatusTx(tx, 'USER_ITEM', 'i-1', 'ForTrade');
    await (service as any).restoreAssetStatusTx(tx, 'USER_ITEM_VERSION', 'v-1', 'Active');

    expect(tx.userCollection.update).toHaveBeenCalledTimes(2);
    expect(tx.userItem.update).toHaveBeenCalledTimes(2);
    expect(tx.userItemVersion.update).toHaveBeenCalledTimes(2);
  });

  it('creates pending placeholders and executes successful transfers across asset types', async () => {
    const service = new TransactionsService(prismaMock);
    const tx = {
      userCollection: {
        findUnique: jest.fn().mockResolvedValueOnce({
          CollectionId: 'collection-1',
          Condition: 'Mint',
          Currency: 'USD',
          CurrentEstimatedValue: 90,
          PricePaid: 80,
          Location: 'Bogota',
          StorageReference: 'A1',
          Nickname: 'Album copy',
          Notes: 'n',
          SpecialCharacteristics: 'sealed',
        }),
        findFirst: jest.fn().mockResolvedValueOnce(null),
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValueOnce([{ Id: 'recipient-collection-1' }]).mockResolvedValueOnce([{ Id: 'recipient-collection-1' }]).mockResolvedValueOnce([{ Id: 'recipient-collection-2' }, { Id: 'recipient-collection-3' }]),
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }),
        deleteMany: jest.fn(),
      },
      userItem: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({
            ItemId: 'item-1',
            item: { collectionId: 'collection-1' },
            Condition: 'NearMint',
            Currency: 'USD',
            CurrentEstimatedValue: 40,
            PricePaid: 35,
            Location: 'Bogota',
            StorageReference: 'B2',
            Nickname: 'Sticker copy',
            Notes: 'item-note',
            SpecialCharacteristics: 'signed',
          })
          .mockResolvedValueOnce({ ItemId: 'item-1', item: { collectionId: 'collection-1' } })
          .mockResolvedValueOnce({ ItemId: 'item-1' }),
        findFirst: jest.fn().mockResolvedValueOnce(null),
        create: jest.fn(),
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }),
        deleteMany: jest.fn(),
      },
      userItemVersion: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({
            ItemVersionId: 'version-1',
            Condition: 'Mint',
            Currency: 'USD',
            CurrentEstimatedValue: 75,
            PricePaid: 70,
            Location: 'Lima',
            StorageReference: 'C3',
            Nickname: 'Parallel',
            Notes: 'version-note',
            SpecialCharacteristics: 'numbered',
          })
          .mockResolvedValueOnce({ ItemVersionId: 'version-1' }),
        findFirst: jest.fn().mockResolvedValueOnce(null),
        create: jest.fn(),
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }),
        deleteMany: jest.fn(),
      },
    } as any;

    await (service as any).createPendingReceivingPlaceholdersTx(
      tx,
      { Id: 'tx-placeholders', Type: 'EXCHANGE' },
      [
        { assetType: 'USER_COLLECTION', assetRecordId: 'collection-record', toUserId: userA },
        { assetType: 'USER_ITEM', assetRecordId: 'item-record', toUserId: userA },
        { assetType: 'USER_ITEM_VERSION', assetRecordId: 'version-record', toUserId: userA },
      ],
    );

    expect(tx.userCollection.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ UserId: userA, CollectionId: 'collection-1', Status: 'Pending' }) }),
    );
    expect(tx.userItem.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ UserCollectionId: 'recipient-collection-1', ItemId: 'item-1', Status: 'Pending' }) }),
    );
    expect(tx.userItemVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ ItemVersionId: 'version-1', Status: 'Pending' }) }),
    );

    await expect(
      (service as any).resolveRecipientCollectionForTemplateTx(tx, userA, 'collection-1'),
    ).resolves.toBe('recipient-collection-1');

    await (service as any).executeTransferTx(
      tx,
      { Id: 'tx-move-1', Type: 'PURCHASE' },
      { AssetType: 'USER_COLLECTION', AssetRecordId: 'collection-record', FromUserId: userB, ToUserId: userA },
    );
    await (service as any).executeTransferTx(
      tx,
      { Id: 'tx-move-2', Type: 'EXCHANGE' },
      { AssetType: 'USER_ITEM', AssetRecordId: 'item-record', FromUserId: userB, ToUserId: userA },
    );
    await (service as any).executeTransferTx(
      tx,
      { Id: 'tx-move-3', Type: 'EXCHANGE' },
      { AssetType: 'USER_ITEM_VERSION', AssetRecordId: 'version-record', FromUserId: userB, ToUserId: userA },
    );

    expect(tx.userCollection.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ UserId: userA, Status: 'New', AcquisitionType: 'Purchase' }) }),
    );
    expect(tx.userItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ UserId: userA, UserCollectionId: null, Status: 'New', AcquisitionType: 'Trade' }) }),
    );
    expect(tx.userItemVersion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ UserId: userA, Status: 'New', AcquisitionType: 'Trade' }) }),
    );
    expect(tx.userCollection.deleteMany).toHaveBeenCalled();
    expect(tx.userItem.deleteMany).toHaveBeenCalled();
    expect(tx.userItemVersion.deleteMany).toHaveBeenCalled();
  });

  it('advances transaction guide states and dispatches notifications', async () => {
    const service = new TransactionsService(prismaMock);

    prismaMock.tradingTransactionGuideMessage.create
      .mockResolvedValueOnce({ Id: 'selection-1' })
      .mockResolvedValueOnce({ Id: 'system-1' })
      .mockResolvedValueOnce({ Id: 'selection-2' })
      .mockResolvedValueOnce({ Id: 'system-2' })
      .mockResolvedValueOnce({ Id: 'selection-3' });
    prismaMock.tradingTransactionGuideThread.update
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});
    prismaMock.tradingTransaction.findUnique
      .mockResolvedValueOnce({ InitiatorUserId: userA, CounterpartyUserId: userB })
      .mockResolvedValueOnce({ InitiatorUserId: userA, CounterpartyUserId: userB })
      .mockResolvedValueOnce({ InitiatorUserId: userA, CounterpartyUserId: userB });

    const guideSpy = jest.spyOn(service, 'getTransactionGuide');
    guideSpy
      .mockResolvedValueOnce({ Id: 'thread-1' } as any)
      .mockResolvedValueOnce({ Id: 'thread-1', CurrentStep: 'MEETING_ZONE' } as any)
      .mockResolvedValueOnce({ Id: 'thread-1' } as any)
      .mockResolvedValueOnce({ Id: 'thread-1', CurrentStep: 'MEETING_DATE' } as any)
      .mockResolvedValueOnce({ Id: 'thread-1' } as any)
      .mockResolvedValueOnce({ Id: 'thread-1', Status: 'COMPLETED' } as any);

    await expect(
      service.answerTransactionGuide('tx-guide', userA, { stepKey: 'DELIVERY_MODE', value: 'PRESENCIAL' }),
    ).resolves.toEqual(expect.objectContaining({ CurrentStep: 'MEETING_ZONE' }));

    await expect(
      service.answerTransactionGuide('tx-guide', userA, { stepKey: 'DAY_STATUS', value: 'SURGIO_PROBLEMA_REAGENDAR' }),
    ).resolves.toEqual(expect.objectContaining({ CurrentStep: 'MEETING_DATE' }));

    await expect(
      service.answerTransactionGuide('tx-guide', userA, { stepKey: 'DELIVERY_CONFIRMATION', value: 'ok' }),
    ).resolves.toEqual(expect.objectContaining({ Status: 'COMPLETED' }));

    expect(prismaMock.tradingTransactionGuideThread.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ DeliveryMode: 'PRESENCIAL', CurrentStep: 'MEETING_ZONE' }) }),
    );
    expect(prismaMock.tradingTransactionGuideThread.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ LastEvent: 'SURGIO_PROBLEMA_REAGENDAR', FineApplied: true, CurrentStep: 'MEETING_DATE' }) }),
    );
    expect(prismaMock.tradingTransactionGuideThread.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ LastEvent: 'ENTREGA_CONFIRMADA', Status: 'COMPLETED' }) }),
    );

    expect(dispatchSystemNotification).toHaveBeenCalled();
  });

  it('cancels pending transactions and returns snapshot when already cancelled', async () => {
    const service = new TransactionsService(prismaMock);
    const snapshotSpy = jest.spyOn(service as any, 'getTransactionSnapshotTx').mockResolvedValue({ Id: 'tx-cancelled' });

    txMock.tradingTransaction.findUnique
      .mockResolvedValueOnce({
        Id: 'tx-c1',
        InitiatorUserId: userA,
        CounterpartyUserId: userB,
        Status: 'PENDING_CONFIRMATION',
        transfers: [{ Status: 'PENDING_CONFIRMATION' }],
      })
      .mockResolvedValueOnce({
        Id: 'tx-c2',
        InitiatorUserId: userA,
        CounterpartyUserId: userB,
        Status: 'CANCELLED',
        transfers: [],
      });

    const cancelTxSpy = jest.spyOn(service as any, 'cancelTransactionTx').mockResolvedValue(undefined);

    await expect(service.cancelTransaction('tx-c1', userA, 'cancel now')).resolves.toEqual({ Id: 'tx-cancelled' });
    await expect(service.cancelTransaction('tx-c2', userA, 'already')).resolves.toEqual({ Id: 'tx-cancelled' });

    expect(cancelTxSpy).toHaveBeenCalledTimes(1);
    expect(snapshotSpy).toHaveBeenCalled();
  });

  it('opens disputes with creation flow and without status mutation for completed transactions', async () => {
    const service = new TransactionsService(prismaMock);
    const dispatchSpy = jest.spyOn(service as any, 'dispatchMarketPriceRecompute').mockImplementation(() => undefined);

    txMock.tradingTransaction.findUnique
      .mockResolvedValueOnce({
        Id: 'tx-open-1',
        InitiatorUserId: userA,
        CounterpartyUserId: userB,
        Status: 'PENDING_CONFIRMATION',
      })
      .mockResolvedValueOnce({
        Id: 'tx-open-2',
        InitiatorUserId: userA,
        CounterpartyUserId: userB,
        Status: 'COMPLETED',
      });
    txMock.tradingDispute.findFirst.mockResolvedValue(null);
    txMock.tradingDispute.create
      .mockResolvedValueOnce({ Id: 'disp-1' })
      .mockResolvedValueOnce({ Id: 'disp-2' });

    await expect(service.openDispute('tx-open-1', userA, 'pending issue')).resolves.toEqual(
      expect.objectContaining({ Id: 'disp-1' }),
    );
    await expect(service.openDispute('tx-open-2', userA, 'completed issue')).resolves.toEqual(
      expect.objectContaining({ Id: 'disp-2' }),
    );

    expect(txMock.tradingTransaction.update).toHaveBeenCalledTimes(3);
    expect(txMock.tradingTransfer.updateMany).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('resolves disputes as system for cancel, resume and reject actions', async () => {
    const service = new TransactionsService(prismaMock);
    const snapshotSpy = jest.spyOn(service as any, 'getTransactionSnapshotTx').mockResolvedValue({ Id: 'tx-system' });
    const cancelTxSpy = jest.spyOn(service as any, 'cancelTransactionTx').mockResolvedValue(undefined);
    const dispatchSpy = jest.spyOn(service as any, 'dispatchMarketPriceRecompute').mockImplementation(() => undefined);

    txMock.tradingDispute.findUnique
      .mockResolvedValueOnce({ Id: 'sd-1', Status: 'OPEN', TransactionId: 'tx-system-1' })
      .mockResolvedValueOnce({ Id: 'sd-2', Status: 'OPEN', TransactionId: 'tx-system-2' })
      .mockResolvedValueOnce({ Id: 'sd-3', Status: 'OPEN', TransactionId: 'tx-system-3' });
    txMock.tradingTransaction.findUnique
      .mockResolvedValueOnce({ Id: 'tx-system-1', Status: 'DISPUTED', transfers: [] })
      .mockResolvedValueOnce({ Id: 'tx-system-2', Status: 'DISPUTED', transfers: [] })
      .mockResolvedValueOnce({ Id: 'tx-system-3', Status: 'COMPLETED', transfers: [] });
    txMock.tradingTransaction.update
      .mockResolvedValueOnce({ Id: 'tx-system-1', Status: 'PENDING_CONFIRMATION', ItemId: null, ItemVersionId: null, CollectionId: null })
      .mockResolvedValueOnce({ Id: 'tx-system-1', Status: 'PENDING_CONFIRMATION', ItemId: null, ItemVersionId: null, CollectionId: null })
      .mockResolvedValueOnce({ Id: 'tx-system-2', Status: 'PENDING_CONFIRMATION', ItemId: null, ItemVersionId: null, CollectionId: null })
      .mockResolvedValueOnce({ Id: 'tx-system-2', Status: 'PENDING_CONFIRMATION', ItemId: null, ItemVersionId: null, CollectionId: null })
      .mockResolvedValueOnce({ Id: 'tx-system-3', Status: 'COMPLETED', ItemId: 'i3', ItemVersionId: 'iv3', CollectionId: 'c3' })
      .mockResolvedValueOnce({ Id: 'tx-system-3', Status: 'COMPLETED', ItemId: 'i3', ItemVersionId: 'iv3', CollectionId: 'c3' });

    await expect(service.resolveDisputeAsSystem('sd-1', userA, 'CANCEL_TRANSACTION', 'cancel')).resolves.toEqual({ Id: 'tx-system' });
    await expect(service.resolveDisputeAsSystem('sd-2', userA, 'RESUME', 'resume')).resolves.toEqual({ Id: 'tx-system' });
    await expect(service.resolveDisputeAsSystem('sd-3', userA, 'REJECT', 'reject')).resolves.toEqual({ Id: 'tx-system' });

    expect(cancelTxSpy).toHaveBeenCalledTimes(1);
    expect(txMock.tradingTransfer.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ Status: 'DISPUTED' }) }),
    );
    expect(snapshotSpy).toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });
});
