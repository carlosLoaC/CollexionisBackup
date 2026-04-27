import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../../src/catalog-stats.service';
import { PrismaService } from '../../src/prisma.service';
import { UserCollectionService } from '../../src/user_collection/user_collection.service';

describe('UserCollectionService', () => {
  let service: UserCollectionService;

  const prismaMock: any = {
    collection: { findUnique: jest.fn() },
    item: { groupBy: jest.fn(), count: jest.fn() },
    userItem: { findMany: jest.fn() },
    userCollection: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    userCollectionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const statsMock: Partial<CatalogStatsService> = {
    recalculateOnCollectionEntry: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UserCollectionService(prismaMock as PrismaService, statsMock as CatalogStatsService);
  });

  it('create requires actor id', async () => {
    await expect(service.create({ CollectionId: 'c1' } as any)).rejects.toThrow(BadRequestException);
  });

  it('create fails when collection does not exist', async () => {
    prismaMock.collection.findUnique.mockResolvedValueOnce(null);
    prismaMock.userCollection.count.mockResolvedValueOnce(0);

    await expect(service.create({ UserId: 'u1', CollectionId: 'c1' } as any)).rejects.toThrow(NotFoundException);
  });

  it('findByUserAndCollection throws when not found', async () => {
    prismaMock.userCollection.findFirst.mockResolvedValueOnce(null);

    await expect(service.findByUserAndCollection('u1', 'c1')).rejects.toThrow(NotFoundException);
  });

  it('update blocks trading records', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading' } as any);

    await expect(service.update('x', { status: 'Active' } as any)).rejects.toThrow(ForbiddenException);
  });

  it('update validates valuation for market statuses', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'x',
      Status: 'Active',
      UserId: 'u1',
      CurrentEstimatedValue: 0,
      PricePaid: 0,
    } as any);

    await expect(service.update('x', { status: 'ForSale' } as any)).rejects.toThrow(BadRequestException);
  });

  it('SECURITY: update rejects request from non-owner actor (IDOR prevention)', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Active', UserId: 'owner-1' } as any);
    await expect(service.update('x', {} as any, 'attacker-2')).rejects.toThrow(ForbiddenException);
  });

  it('SECURITY: delete rejects request from non-owner actor (IDOR prevention)', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Active', UserId: 'owner-1' } as any);
    await expect(service.delete('x', 'attacker-2')).rejects.toThrow(ForbiddenException);
  });

  it('delete blocks trading records', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading', UserId: 'u1' } as any);

    await expect(service.delete('x')).rejects.toThrow(ForbiddenException);
  });

  it('create returns lite payload and triggers stats recalculation', async () => {
    prismaMock.collection.findUnique.mockResolvedValueOnce({ id: 'c1' });
    prismaMock.userCollection.count.mockResolvedValueOnce(0);
    prismaMock.userCollection.create.mockResolvedValueOnce({
      Id: 'uc1',
      UserId: 'u1',
      CollectionId: 'c1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      Nickname: 'copia 1',
      inventoryImages: [],
    });

    const result = await service.create({ UserId: 'u1', CollectionId: 'c1' } as any, { lite: true });

    expect(result).toEqual(expect.objectContaining({ Id: 'uc1', CollectionId: 'c1' }));
    expect(statsMock.recalculateOnCollectionEntry).toHaveBeenCalledWith('c1');
  });

  it('returns rows for status/condition/acquisition filters', async () => {
    prismaMock.userCollection.findMany
      .mockResolvedValueOnce([{ Id: '1', Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry' }])
      .mockResolvedValueOnce([{ Id: '2', Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase' }])
      .mockResolvedValueOnce([{ Id: '3', Status: 'Active', Condition: 'NearMint', AcquisitionType: 'Purchase' }]);

    await expect(service.findByStatus('Owned' as any)).resolves.toHaveLength(1);
    await expect(service.findByCondition('Mint' as any)).resolves.toHaveLength(1);
    await expect(service.findByAcquisitionType('Purchase' as any)).resolves.toHaveLength(1);
  });

  it('computes user collection stats aggregates', async () => {
    prismaMock.userCollection.findMany.mockResolvedValueOnce([
      { Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase', PricePaid: 10, CurrentEstimatedValue: 12 },
      { Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry', PricePaid: null, CurrentEstimatedValue: 8 },
      { Status: 'Wishlist', Condition: 'Good', AcquisitionType: 'Trade', PricePaid: 5, CurrentEstimatedValue: null },
    ]);

    const stats = await service.getUserCollectionStats('u1');

    expect(stats.totalCollections).toBe(3);
    expect(stats.byStatus.Owned).toBe(2);
    expect(stats.byCondition.Mint).toBe(1);
    expect(stats.byAcquisitionType.Purchase).toBe(1);
    expect(stats.totalInvested).toBe(15);
    expect(stats.totalEstimatedValue).toBe(20);
  });

  it('updates collection and stamps ListedAt on first market transition', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'uc1',
      Status: 'Active',
      CollectionId: 'c1',
      UserId: 'u1',
      CurrentEstimatedValue: 10,
      PricePaid: 5,
    } as any);
    prismaMock.userCollection.update.mockResolvedValueOnce({});
    prismaMock.userCollection.findUnique.mockResolvedValueOnce({
      Id: 'uc1',
      UserId: 'u1',
      CollectionId: 'c1',
      Status: 'ForSale',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });

    const result = await service.update('uc1', { status: 'ForSale', currentEstimatedValue: 12 } as any);

    expect(prismaMock.userCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { Id: 'uc1' },
        data: expect.objectContaining({ Status: 'ForSale', ListedAt: expect.any(Date) }),
      }),
    );
    expect(result).toEqual(expect.objectContaining({ Id: 'uc1', Status: 'ForSale' }));
  });

  it('clears ListedAt when moving out of market statuses', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'uc1',
      Status: 'ForSale',
      CollectionId: 'c1',
      UserId: 'u1',
      CurrentEstimatedValue: 10,
      PricePaid: 5,
    } as any);
    prismaMock.userCollection.update.mockResolvedValueOnce({});
    prismaMock.userCollection.findUnique.mockResolvedValueOnce({
      Id: 'uc1',
      UserId: 'u1',
      CollectionId: 'c1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });

    await service.update('uc1', { status: 'Active' } as any);

    expect(prismaMock.userCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ Status: 'Active', ListedAt: null }),
      }),
    );
  });

  it('deletes collection when not in Trading state', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Active' } as any);

    await service.delete('x');

    expect(prismaMock.userCollection.delete).toHaveBeenCalledWith({ where: { Id: 'x' } });
  });

  it('findByUserAndCollectionMany returns progress-enriched rows', async () => {
    prismaMock.userCollection.findMany.mockResolvedValueOnce([
      {
        Id: 'uc1',
        UserId: 'u1',
        CollectionId: 'c1',
        Status: 'Active',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        collection: { id: 'c1', totalItems: 2, collectionType: { supportsContainer: false } },
        inventoryImages: [],
      },
    ]);
    prismaMock.item.groupBy.mockResolvedValueOnce([{ collectionId: 'c1', _count: { _all: 2 } }]);
    prismaMock.userItem.findMany.mockResolvedValueOnce([
      { ItemId: 'i1', UserCollectionId: 'uc1', Status: 'Owned', item: { collectionId: 'c1' } },
      { ItemId: 'i2', UserCollectionId: 'uc1', Status: 'Owned', item: { collectionId: 'c1' } },
    ]);

    const rows = await service.findByUserAndCollectionMany('u1', 'c1');

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(
      expect.objectContaining({ totalItemsCount: 2, ownedItemsCount: 2, missingItemsCount: 0, completionPercentage: 100 }),
    );
  });

  it('buildProgressByUserCollection and helper methods handle edge branches', async () => {
    await expect((service as any).buildProgressByUserCollection('u1', [])).resolves.toEqual(new Map());

    const base = (service as any).getCollectionTotalItemsCount({ totalItems: 3, collectionType: { supportsContainer: true, defaultContainerType: 'ALBUM' } }, 0);
    const fallback = (service as any).getCollectionTotalItemsCount({ collectionType: { supportsContainer: false } }, 4);

    expect(base).toBe(4);
    expect(fallback).toBe(4);
  });

  it('syncInventoryImages no-ops and creates payload when mutation is present', async () => {
    await (service as any).syncInventoryImages('uc1', {});
    expect(prismaMock.userCollectionImage.deleteMany).not.toHaveBeenCalled();

    await (service as any).syncInventoryImages('uc1', {
      inventoryPrimaryImageUrl: 'https://img/one.png',
      inventoryImages: [{ url: 'https://img/one.png', isPrimary: true }],
    });

    expect(prismaMock.userCollectionImage.deleteMany).toHaveBeenCalledWith({ where: { UserCollectionId: 'uc1' } });
    expect(prismaMock.userCollectionImage.createMany).toHaveBeenCalled();
  });
});
