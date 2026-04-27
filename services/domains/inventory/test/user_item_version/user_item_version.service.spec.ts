import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CatalogStatsService } from '../../src/catalog-stats.service';
import { PrismaService } from '../../src/prisma.service';
import { UserItemVersionService } from '../../src/user_item_version/user_item_version.service';

describe('UserItemVersionService', () => {
  let service: UserItemVersionService;

  const prismaMock: any = {
    itemVersion: { findUnique: jest.fn() },
    userItemVersion: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    userItemVersionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const statsMock: Partial<CatalogStatsService> = {
    recalculateOnItemVersionEntry: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UserItemVersionService(prismaMock as PrismaService, statsMock as CatalogStatsService);
  });

  it('create requires actor id', async () => {
    await expect(service.create({ ItemVersionId: 'v1' } as any)).rejects.toThrow(BadRequestException);
  });

  it('create fails when version does not exist', async () => {
    prismaMock.itemVersion.findUnique.mockResolvedValueOnce(null);
    prismaMock.userItemVersion.count.mockResolvedValueOnce(0);

    await expect(service.create({ UserId: 'u1', ItemVersionId: 'v1' } as any)).rejects.toThrow(NotFoundException);
  });

  it('findByUserAndItemVersion throws when not found', async () => {
    prismaMock.userItemVersion.findFirst.mockResolvedValueOnce(null);

    await expect(service.findByUserAndItemVersion('u1', 'v1')).rejects.toThrow(NotFoundException);
  });

  it('update blocks trading records and validates valuation', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading' } as any);
    await expect(service.update('x', { Status: 'Active' } as any)).rejects.toThrow(ForbiddenException);

    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'x',
      Status: 'Active',
      CurrentEstimatedValue: 0,
      PricePaid: 0,
    } as any);
    await expect(service.update('x', { Status: 'ForSale' } as any)).rejects.toThrow(BadRequestException);
  });

  it('delete blocks trading records', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Trading' } as any);

    await expect(service.delete('x')).rejects.toThrow(ForbiddenException);
  });

  it('create returns lite payload and triggers version stats recalculation', async () => {
    prismaMock.itemVersion.findUnique.mockResolvedValueOnce({ id: 'v1' });
    prismaMock.userItemVersion.count.mockResolvedValueOnce(0);
    prismaMock.userItemVersion.create.mockResolvedValueOnce({
      Id: 'uiv1',
      UserId: 'u1',
      ItemVersionId: 'v1',
      Status: 'Active',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      Nickname: 'copia 1',
      inventoryImages: [],
    });

    const result = await service.create({ UserId: 'u1', ItemVersionId: 'v1' } as any, { lite: true });

    expect(result).toEqual(expect.objectContaining({ Id: 'uiv1', ItemVersionId: 'v1' }));
    expect(statsMock.recalculateOnItemVersionEntry).toHaveBeenCalledWith('v1');
  });

  it('returns rows for status/condition/acquisition filters', async () => {
    prismaMock.userItemVersion.findMany
      .mockResolvedValueOnce([{ Id: '1', Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry' }])
      .mockResolvedValueOnce([{ Id: '2', Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase' }])
      .mockResolvedValueOnce([{ Id: '3', Status: 'Active', Condition: 'NearMint', AcquisitionType: 'Purchase' }]);

    await expect(service.findByStatus('Owned' as any)).resolves.toHaveLength(1);
    await expect(service.findByCondition('Mint' as any)).resolves.toHaveLength(1);
    await expect(service.findByAcquisitionType('Purchase' as any)).resolves.toHaveLength(1);
  });

  it('computes user item version stats aggregates', async () => {
    prismaMock.userItemVersion.findMany.mockResolvedValueOnce([
      { Status: 'Owned', Condition: 'Mint', AcquisitionType: 'Purchase', PricePaid: 11, CurrentEstimatedValue: 14 },
      { Status: 'Owned', Condition: 'NearMint', AcquisitionType: 'ManualEntry', PricePaid: null, CurrentEstimatedValue: 6 },
      { Status: 'Wishlist', Condition: 'Good', AcquisitionType: 'Trade', PricePaid: 4, CurrentEstimatedValue: null },
    ]);

    const stats = await service.getUserItemVersionStats('u1');

    expect(stats.totalItemVersions).toBe(3);
    expect(stats.byStatus.Owned).toBe(2);
    expect(stats.byCondition.Mint).toBe(1);
    expect(stats.byAcquisitionType.Purchase).toBe(1);
    expect(stats.totalInvested).toBe(15);
    expect(stats.totalEstimatedValue).toBe(20);
  });

  it('findByVersionAndUser includes itemVersion relation in mapped rows', async () => {
    prismaMock.userItemVersion.findMany.mockResolvedValueOnce([
      {
        Id: 'uiv-1',
        UserId: 'u1',
        ItemVersionId: 'v1',
        Status: 'Owned',
        AcquisitionType: 'ManualEntry',
        Condition: 'NearMint',
        Currency: 'USD',
        inventoryImages: [],
        itemVersion: { id: 'v1' },
      },
    ]);

    const rows = await service.findByVersionAndUser('v1', 'u1');

    expect(rows).toHaveLength(1);
    expect((rows[0] as any).itemVersion).toEqual({ id: 'v1' });
  });

  it('findById throws when not found and returns expanded row when found', async () => {
    prismaMock.userItemVersion.findUnique.mockResolvedValueOnce(null);
    await expect(service.findById('missing')).rejects.toThrow(NotFoundException);

    prismaMock.userItemVersion.findUnique.mockResolvedValueOnce({
      Id: 'uiv1',
      UserId: 'u1',
      ItemVersionId: 'v1',
      Status: 'Owned',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
      itemVersion: { id: 'v1' },
    });
    const row = await service.findById('uiv1');
    expect((row as any).itemVersion).toEqual({ id: 'v1' });
  });

  it('updates version with market transition and sets ListedAt', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({
      Id: 'uiv1',
      Status: 'Active',
      ItemVersionId: 'v1',
      UserId: 'u1',
      CurrentEstimatedValue: 11,
      PricePaid: 9,
    } as any);
    prismaMock.userItemVersion.update.mockResolvedValueOnce({});
    prismaMock.userItemVersion.findUnique.mockResolvedValueOnce({
      Id: 'uiv1',
      UserId: 'u1',
      ItemVersionId: 'v1',
      Status: 'ForSale',
      AcquisitionType: 'ManualEntry',
      Condition: 'NearMint',
      Currency: 'USD',
      inventoryImages: [],
    });

    const result = await service.update('uiv1', { Status: 'ForSale', CurrentEstimatedValue: 14 } as any);

    expect(prismaMock.userItemVersion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { Id: 'uiv1' },
        data: expect.objectContaining({ Status: 'ForSale', ListedAt: expect.any(Date) }),
      }),
    );
    expect(result).toEqual(expect.objectContaining({ Id: 'uiv1', Status: 'ForSale' }));
  });

  it('deletes version when not in Trading state', async () => {
    jest.spyOn(service, 'findById').mockResolvedValueOnce({ Id: 'x', Status: 'Owned' } as any);

    await service.delete('x');

    expect(prismaMock.userItemVersion.delete).toHaveBeenCalledWith({ where: { Id: 'x' } });
  });

  it('syncInventoryImages no-ops and persists rows when mutation exists', async () => {
    await (service as any).syncInventoryImages('uiv1', {});
    expect(prismaMock.userItemVersionImage.deleteMany).not.toHaveBeenCalled();

    await (service as any).syncInventoryImages('uiv1', {
      inventoryPrimaryImageUrl: 'https://img/version.png',
      inventoryImages: [{ url: 'https://img/version.png', isPrimary: true }],
    });

    expect(prismaMock.userItemVersionImage.deleteMany).toHaveBeenCalledWith({ where: { UserItemVersionId: 'uiv1' } });
    expect(prismaMock.userItemVersionImage.createMany).toHaveBeenCalled();
  });
});
