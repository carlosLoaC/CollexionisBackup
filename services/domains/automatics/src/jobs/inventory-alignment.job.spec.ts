import { SuggestionStatus } from '@collexionis/lib/prisma-client';
import { InventoryAlignmentJob } from './inventory-alignment.job';

describe('InventoryAlignmentJob', () => {
  const prismaMock: any = {
    item: { findMany: jest.fn(), update: jest.fn() },
    itemVersion: { findMany: jest.fn(), update: jest.fn() },
    collection: { findMany: jest.fn(), update: jest.fn() },
    userItem: { updateMany: jest.fn() },
    userItemVersion: { updateMany: jest.fn() },
    userCollection: { updateMany: jest.fn() },
    suggestion: { findFirst: jest.fn() },
  };

  beforeEach(() => jest.clearAllMocks());

  it('returns zero summary when there are no rejected entities', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([]);
    prismaMock.collection.findMany.mockResolvedValueOnce([]);

    const job = new InventoryAlignmentJob(prismaMock);
    await expect(job.run()).resolves.toEqual({ items: 0, itemVersions: 0, collections: 0, errors: 0 });
  });

  it('aligns rejected item to best canonical match', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([
      { id: 'item-rejected', similarityMatches: [{ itemId: 'item-canonical', score: 0.9 }] },
    ]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([]);
    prismaMock.collection.findMany.mockResolvedValueOnce([]);
    prismaMock.suggestion.findFirst.mockResolvedValueOnce({ oldValue: null });
    prismaMock.userItem.updateMany.mockResolvedValueOnce({ count: 4 });
    prismaMock.item.update.mockResolvedValueOnce({ id: 'item-rejected', suggestionStatus: SuggestionStatus.MERGED });

    const job = new InventoryAlignmentJob(prismaMock);
    await expect(job.run()).resolves.toEqual({ items: 4, itemVersions: 0, collections: 0, errors: 0 });

    expect(prismaMock.userItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ItemId: 'item-rejected' }, data: { ItemId: 'item-canonical' } }),
    );
  });

  it('aligns rejected itemVersion and collection entities', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([
      { id: 'ver-rejected', similarityMatches: [{ itemVersionId: 'ver-canonical', score: 0.8 }] },
    ]);
    prismaMock.collection.findMany.mockResolvedValueOnce([
      { id: 'col-rejected', similarityMatches: [{ collectionId: 'col-canonical', score: 0.7 }] },
    ]);
    prismaMock.suggestion.findFirst
      .mockResolvedValueOnce({ oldValue: 'none' })
      .mockResolvedValueOnce({ oldValue: 'null' });
    prismaMock.userItemVersion.updateMany.mockResolvedValueOnce({ count: 2 });
    prismaMock.userCollection.updateMany.mockResolvedValueOnce({ count: 3 });
    prismaMock.itemVersion.update.mockResolvedValueOnce({ id: 'ver-rejected' });
    prismaMock.collection.update.mockResolvedValueOnce({ id: 'col-rejected' });

    const job = new InventoryAlignmentJob(prismaMock);
    await expect(job.run()).resolves.toEqual({ items: 0, itemVersions: 2, collections: 3, errors: 0 });
  });

  it('skips alignment when suggestion is not a rejected creation or when match is missing', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([
      { id: 'item-skip', similarityMatches: [] },
    ]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([]);
    prismaMock.collection.findMany.mockResolvedValueOnce([]);
    prismaMock.suggestion.findFirst.mockResolvedValueOnce({ oldValue: 'existing-value' });

    const job = new InventoryAlignmentJob(prismaMock);
    await expect(job.run()).resolves.toEqual({ items: 0, itemVersions: 0, collections: 0, errors: 0 });
  });

  it('increments errors when alignment operation throws', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([
      { id: 'item-error', similarityMatches: [{ itemId: 'item-canonical', score: 0.9 }] },
    ]);
    prismaMock.itemVersion.findMany.mockResolvedValueOnce([]);
    prismaMock.collection.findMany.mockResolvedValueOnce([]);
    prismaMock.suggestion.findFirst.mockResolvedValueOnce({ oldValue: null });
    prismaMock.userItem.updateMany.mockRejectedValueOnce(new Error('db-write-failed'));

    const job = new InventoryAlignmentJob(prismaMock);
    await expect(job.run()).resolves.toEqual({ items: 0, itemVersions: 0, collections: 0, errors: 1 });
  });
});
