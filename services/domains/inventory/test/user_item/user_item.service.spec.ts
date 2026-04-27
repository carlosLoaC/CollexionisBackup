import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../../src/catalog-stats.service';
import { PrismaService } from '../../src/prisma.service';
import { UserItemService } from '../../src/user_item/user_item.service';

describe('UserItemService', () => {
  let service: UserItemService;

  const prismaMock: any = {
    item: { findUnique: jest.fn(), findMany: jest.fn() },
    userItem: {
      count: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    userCollection: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
    userItemImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const statsMock: Partial<CatalogStatsService> = {
    recalculateOnItemEntry: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UserItemService(prismaMock as PrismaService, statsMock as CatalogStatsService);
  });

  it('create requires actor id', async () => {
    await expect(service.create({ ItemId: 'i1' } as any)).rejects.toThrow(BadRequestException);
  });

  it('create fails when item does not exist', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce(null);
    prismaMock.userItem.count.mockResolvedValueOnce(0);

    await expect(service.create({ UserId: 'u1', ItemId: 'i1' } as any)).rejects.toThrow(NotFoundException);
  });

  it('create validates userCollectionId ownership and collection consistency', async () => {
    prismaMock.item.findUnique.mockResolvedValue({ id: 'i1', collectionId: 'c1' });
    prismaMock.userItem.count.mockResolvedValue(0);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.create({ UserId: 'u1', ItemId: 'i1', UserCollectionId: 'uc1' } as any),
    ).rejects.toThrow(BadRequestException);

    prismaMock.userCollection.findFirst.mockResolvedValueOnce({ Id: 'uc1', CollectionId: 'c2' });
    await expect(
      service.create({ UserId: 'u1', ItemId: 'i1', UserCollectionId: 'uc1' } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('update blocks trading records and validates valuation', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading', UserId: 'u1' } as any);
    await expect(service.update('x', { status: 'Active' } as any)).rejects.toThrow(ForbiddenException);

    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'x',
      Status: 'Active',
      UserId: 'u1',
      CurrentEstimatedValue: 0,
      PricePaid: 0,
    } as any);
    await expect(service.update('x', { status: 'ForAuction' } as any)).rejects.toThrow(BadRequestException);
  });

  it('SECURITY: update rejects request from non-owner actor (IDOR prevention)', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Active', UserId: 'owner-1' } as any);
    await expect(service.update('x', {} as any, 'attacker-2')).rejects.toThrow(ForbiddenException);
  });

  it('SECURITY: delete rejects request from non-owner actor (IDOR prevention)', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Active', UserId: 'owner-1' } as any);
    await expect(service.delete('x', 'attacker-2')).rejects.toThrow(ForbiddenException);
  });

  it('findByUserAndItem throws when not found', async () => {
    prismaMock.userItem.findFirst.mockResolvedValueOnce(null);

    await expect(service.findByUserAndItem('u1', 'i1')).rejects.toThrow(NotFoundException);
  });

  it('delete blocks trading records', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading', UserId: 'u1' } as any);

    await expect(service.delete('x')).rejects.toThrow(ForbiddenException);
  });

  it('create reuses incoming NEW row when userCollectionId is provided and compatible', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce({ id: 'i1', collectionId: 'c1' });
    prismaMock.userItem.count.mockResolvedValueOnce(2);
    prismaMock.userCollection.findFirst.mockResolvedValueOnce({ Id: 'uc1', CollectionId: 'c1' });
    prismaMock.userItem.findFirst.mockResolvedValueOnce({
      Id: 'ui-new',
      UserId: 'u1',
      ItemId: 'i1',
      UserCollectionId: null,
      Status: 'New',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });
    prismaMock.userItem.update.mockResolvedValueOnce({
      Id: 'ui-new',
      UserId: 'u1',
      ItemId: 'i1',
      UserCollectionId: 'uc1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });

    const result = await service.create(
      { UserId: 'u1', ItemId: 'i1', UserCollectionId: 'uc1', Status: 'Active' } as any,
      { lite: true },
    );

    expect(prismaMock.userItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { Id: 'ui-new' }, data: expect.objectContaining({ UserCollectionId: 'uc1' }) }),
    );
    expect(result).toEqual(expect.objectContaining({ Id: 'ui-new', UserCollectionId: 'uc1' }));
  });

  it('create persists inventory images when mutation payload is provided', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce({ id: 'i1', collectionId: 'c1' });
    prismaMock.userItem.count.mockResolvedValueOnce(0);
    prismaMock.userItem.create.mockResolvedValueOnce({
      Id: 'ui-img',
      UserId: 'u1',
      ItemId: 'i1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      Nickname: 'copia 1',
      inventoryImages: [],
    });

    await service.create(
      {
        UserId: 'u1',
        ItemId: 'i1',
        inventoryPrimaryImageUrl: 'https://img/one.png',
      } as any,
      { lite: true },
    );

    expect(prismaMock.userItemImage.deleteMany).toHaveBeenCalledWith({ where: { UserItemId: 'ui-img' } });
    expect(prismaMock.userItemImage.createMany).toHaveBeenCalled();
  });

  it('create returns lite payload and triggers item stats recalculation', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce({ id: 'i1', collectionId: 'c1' });
    prismaMock.userItem.count.mockResolvedValueOnce(0);
    prismaMock.userItem.create.mockResolvedValueOnce({
      Id: 'ui1',
      UserId: 'u1',
      ItemId: 'i1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      Nickname: 'copia 1',
      inventoryImages: [],
    });

    const result = await service.create({ UserId: 'u1', ItemId: 'i1' } as any, { lite: true });

    expect(result).toEqual(expect.objectContaining({ Id: 'ui1', ItemId: 'i1' }));
    expect(statsMock.recalculateOnItemEntry).toHaveBeenCalledWith('i1');
  });

  it('returns rows for status/condition/acquisition filters', async () => {
    prismaMock.userItem.findMany
      .mockResolvedValueOnce([{ Id: '1', Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry' }])
      .mockResolvedValueOnce([{ Id: '2', Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase' }])
      .mockResolvedValueOnce([{ Id: '3', Status: 'Active', Condition: 'NearMint', AcquisitionType: 'Purchase' }]);

    await expect(service.findByStatus('Owned' as any)).resolves.toHaveLength(1);
    await expect(service.findByCondition('Mint' as any)).resolves.toHaveLength(1);
    await expect(service.findByAcquisitionType('Purchase' as any)).resolves.toHaveLength(1);
  });

  it('computes user item stats aggregates', async () => {
    prismaMock.userItem.findMany.mockResolvedValueOnce([
      { Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase', PricePaid: 7, CurrentEstimatedValue: 9 },
      { Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry', PricePaid: null, CurrentEstimatedValue: 4 },
      { Status: 'Wishlist', Condition: 'Good', AcquisitionType: 'Trade', PricePaid: 3, CurrentEstimatedValue: null },
    ]);

    const stats = await service.getUserItemStats('u1');

    expect(stats.totalItems).toBe(3);
    expect(stats.byStatus.Owned).toBe(2);
    expect(stats.byCondition.Mint).toBe(1);
    expect(stats.byAcquisitionType.Purchase).toBe(1);
    expect(stats.totalInvested).toBe(10);
    expect(stats.totalEstimatedValue).toBe(13);
  });

  it('findMarketplace returns paged thin payload and total counters', async () => {
    prismaMock.$transaction.mockResolvedValueOnce([
      [
        {
          Id: 'ui-market-1',
          UserId: 'u1',
          ItemId: 'i1',
          UserCollectionId: 'uc1',
          Status: 'ForSale',
          Condition: 'Mint',
          CurrentEstimatedValue: 15,
          Currency: 'USD',
          ListedAt: new Date(),
          inventoryImages: [{ Url: 'https://img/1.png', ThumbnailUrl: 'https://img/1_t.png' }],
        },
      ],
      1,
    ]);

    const result = await service.findMarketplace({ page: 1, limit: 10, status: 'ForSale' });

    expect(result).toEqual(
      expect.objectContaining({
        data: expect.any(Array),
        page: 1,
        limit: 10,
        total: 1,
      }),
    );
  });

  it('findById throws when record does not exist', async () => {
    prismaMock.userItem.findUnique.mockResolvedValueOnce(null);

    await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
  });

  it('findById hydrates item and userCollection relations', async () => {
    prismaMock.userItem.findUnique.mockResolvedValueOnce({
      Id: 'ui1',
      UserId: 'u1',
      ItemId: 'i1',
      UserCollectionId: 'uc1',
      Status: 'Owned',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });
    prismaMock.item.findUnique.mockResolvedValueOnce({
      id: 'i1',
      name: 'Item Name',
      collection: { name: 'Collection Name', collectionTag: { name: 'FIFA' }, publisher: { name: 'Panini' } },
    });
    prismaMock.userCollection.findUnique.mockResolvedValueOnce({ Id: 'uc1', collection: { name: 'Collection Name' } });

    const row = await service.findById('ui1');

    expect((row as any).Item).toEqual(expect.objectContaining({ Id: 'i1' }));
    expect((row as any).UserCollection).toEqual(expect.objectContaining({ Id: 'uc1' }));
  });

  it('findByUser applies pagination and collection filters', async () => {
    prismaMock.userItem.findMany.mockResolvedValueOnce([
      {
        Id: 'ui1',
        UserId: 'u1',
        ItemId: 'i1',
        Status: 'Owned',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        item: { id: 'i1', collection: { name: 'Album' } },
        userCollection: null,
      },
    ]);

    const rows = await service.findByUser('u1', undefined, undefined, undefined, {
      page: 2,
      limit: 5,
      collectionId: 'c1',
    });

    expect(prismaMock.userItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 5, take: 5, where: expect.objectContaining({ UserId: 'u1' }) }),
    );
    expect(rows).toHaveLength(1);
  });

  it('getCollectionItemsWithUserData groups owned/wishlist/new copies and computes totals', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([
      { id: 'it-1', number: '1', versions: [], collection: { id: 'col-1', name: 'Album' } },
      { id: 'it-2', number: '2', versions: [], collection: { id: 'col-1', name: 'Album' } },
    ]);
    prismaMock.userCollection.findMany.mockResolvedValueOnce([{ Id: 'uc-1' }]);
    prismaMock.userItem.findMany.mockResolvedValueOnce([
      {
        Id: 'ui-owned',
        UserId: 'u1',
        ItemId: 'it-1',
        UserCollectionId: 'uc-1',
        Status: 'Owned',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        item: { id: 'it-1', collection: { id: 'col-1', name: 'Album' }, versions: [] },
        userCollection: { Id: 'uc-1', collection: { id: 'col-1', name: 'Album' } },
      },
      {
        Id: 'ui-wish',
        UserId: 'u1',
        ItemId: 'it-2',
        UserCollectionId: null,
        Status: 'InWishlist',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        item: { id: 'it-2', collection: { id: 'col-1', name: 'Album' }, versions: [] },
        userCollection: null,
      },
      {
        Id: 'ui-new',
        UserId: 'u1',
        ItemId: 'it-2',
        UserCollectionId: null,
        Status: 'New',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        item: { id: 'it-2', collection: { id: 'col-1', name: 'Album' }, versions: [] },
        userCollection: null,
      },
    ]);

    const data = await service.getCollectionItemsWithUserData('u1', 'col-1', 'uc-1');

    expect(data).toEqual(
      expect.objectContaining({
        CollectionId: 'col-1',
        UserCollectionId: 'uc-1',
        TotalItems: 2,
        TotalWithOwnedCopies: 2,
      }),
    );
    expect(data.Items[0].HasOwned).toBe(true);
    expect(data.Items[1].HasWishlist).toBe(true);
    expect(data.Items[1].HasNewOwned).toBe(true);
  });

  it('getCollectionItemsWithUserData works without userCollectionId filter', async () => {
    prismaMock.item.findMany.mockResolvedValueOnce([
      { id: 'it-1', number: '1', versions: [], collection: { id: 'col-1', name: 'Album' } },
    ]);
    prismaMock.userCollection.findMany.mockResolvedValueOnce([{ Id: 'uc-1' }]);
    prismaMock.userItem.findMany.mockResolvedValueOnce([
      {
        Id: 'ui-owned',
        UserId: 'u1',
        ItemId: 'it-1',
        UserCollectionId: 'uc-1',
        Status: 'Owned',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        item: { id: 'it-1', collection: { id: 'col-1', name: 'Album' }, versions: [] },
        userCollection: { Id: 'uc-1', collection: { id: 'col-1', name: 'Album' } },
      },
    ]);

    const data = await service.getCollectionItemsWithUserData('u1', 'col-1');

    expect(data.TotalItems).toBe(1);
    expect(data.TotalWithOwnedCopies).toBe(1);
    expect(data.TotalInWishlist).toBe(0);
  });

  it('update applies listed transitions and delete succeeds for non-trading items', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'ui1',
      Status: 'Active',
      ItemId: 'i1',
      UserId: 'u1',
      CurrentEstimatedValue: 10,
      PricePaid: 8,
    } as any);
    prismaMock.userItem.update.mockResolvedValueOnce({});
    prismaMock.userItem.findUnique.mockResolvedValueOnce({
      Id: 'ui1',
      UserId: 'u1',
      ItemId: 'i1',
      Status: 'ForSale',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });

    const row = await service.update('ui1', { status: 'ForSale', currentEstimatedValue: 12 } as any);
    expect(prismaMock.userItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ Status: 'ForSale', ListedAt: expect.any(Date) }) }),
    );
    expect(row).toEqual(expect.objectContaining({ Id: 'ui1', Status: 'ForSale' }));

    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'ui2', Status: 'ForSale' } as any);
    prismaMock.userItem.update.mockResolvedValueOnce({});
    prismaMock.userItem.findUnique.mockResolvedValueOnce({
      Id: 'ui2',
      UserId: 'u1',
      ItemId: 'i1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });
    await service.update('ui2', { status: 'Active' } as any);
    expect(prismaMock.userItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ Status: 'Active', ListedAt: null }) }),
    );

    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'ui3', Status: 'Owned' } as any);
    await service.delete('ui3');
    expect(prismaMock.userItem.delete).toHaveBeenCalledWith({ where: { Id: 'ui3' } });
  });
});
