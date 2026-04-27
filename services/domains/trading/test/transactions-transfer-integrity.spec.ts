import { ConflictException } from '@nestjs/common';
import { TransactionsService } from '../src/transactions/transactions.service';

describe('TransactionsService transfer integrity', () => {
  const transaction = { Id: 'tx-1', Type: 'PURCHASE' as const };

  it.each([
    {
      assetType: 'USER_COLLECTION',
      buildTx: () => ({
        userCollection: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          deleteMany: jest.fn(),
          findUnique: jest.fn(),
        },
      }),
    },
    {
      assetType: 'USER_ITEM',
      buildTx: () => ({
        userItem: {
          findUnique: jest.fn().mockResolvedValue({
            ItemId: 'item-1',
            item: { collectionId: 'collection-1' },
          }),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          deleteMany: jest.fn(),
        },
        userCollection: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      }),
    },
    {
      assetType: 'USER_ITEM_VERSION',
      buildTx: () => ({
        userItemVersion: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          deleteMany: jest.fn(),
          findUnique: jest.fn(),
        },
      }),
    },
  ])('throws when $assetType transfer affects zero rows', async ({ assetType, buildTx }) => {
    const service = new TransactionsService({} as any);
    const tx = buildTx() as any;

    await expect(
      (service as any).executeTransferTx(tx, transaction, {
        AssetType: assetType,
        AssetRecordId: 'asset-1',
        FromUserId: 'from-user',
        ToUserId: 'to-user',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
