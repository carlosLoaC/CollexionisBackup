import { NotFoundException } from '@nestjs/common';
import { AdministrationService } from './administration.service';

describe('AdministrationService', () => {
  const prismaMock: any = {
    systemSetting: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  let service: AdministrationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdministrationService(prismaMock);
  });

  it('lists settings with pagination and composed filters', async () => {
    prismaMock.systemSetting.findMany.mockResolvedValueOnce([
      {
        id: '1',
        key: 'governance.flag',
        value: 'true',
        description: 'x',
        category: 'governance',
        updatedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    prismaMock.systemSetting.count.mockResolvedValueOnce(1);

    const result = await service.listSystemSettings({
      page: 2,
      limit: 10,
      category: ' governance ',
      keyPrefix: ' governance.',
      search: 'flag',
    } as any);

    expect(prismaMock.systemSetting.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: expect.objectContaining({
          category: 'governance',
          key: { startsWith: 'governance.' },
          OR: expect.any(Array),
        }),
      }),
    );
    expect(result.pagination.pages).toBe(1);
  });

  it('gets, upserts, updates and deletes settings', async () => {
    const row = {
      id: '1',
      key: 'automation.window',
      value: '30',
      description: null,
      category: 'automation',
      updatedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    prismaMock.systemSetting.findUnique.mockResolvedValueOnce(row);
    await expect(service.getSystemSetting('automation.window')).resolves.toEqual(expect.objectContaining({ key: 'automation.window' }));

    prismaMock.systemSetting.upsert.mockResolvedValueOnce(row);
    await expect(service.upsertSystemSetting('automation.window', { value: '30' } as any)).resolves.toEqual(
      expect.objectContaining({ category: 'automation' }),
    );

    prismaMock.systemSetting.findUnique.mockResolvedValueOnce({ id: '1' });
    prismaMock.systemSetting.update.mockResolvedValueOnce({ ...row, value: '35' });
    await expect(service.updateSystemSetting('automation.window', { value: '35', description: '' } as any)).resolves.toEqual(
      expect.objectContaining({ value: '35' }),
    );

    prismaMock.systemSetting.findUnique.mockResolvedValueOnce({ id: '1' });
    prismaMock.systemSetting.delete.mockResolvedValueOnce({ id: '1' });
    await expect(service.deleteSystemSetting('automation.window')).resolves.toEqual({ deleted: true, key: 'automation.window' });
  });

  it('handles not found and bulk upsert', async () => {
    prismaMock.systemSetting.findUnique.mockResolvedValueOnce(null);
    await expect(service.getSystemSetting('missing.key')).rejects.toThrow(NotFoundException);

    prismaMock.systemSetting.upsert
      .mockResolvedValueOnce({
        id: '1', key: 'k1', value: 'v1', description: null, category: 'k1', updatedBy: null, createdAt: new Date(), updatedAt: new Date(),
      })
      .mockResolvedValueOnce({
        id: '2', key: 'k2', value: 'v2', description: null, category: 'k2', updatedBy: null, createdAt: new Date(), updatedAt: new Date(),
      });

    await expect(
      service.bulkUpsertSystemSettings([
        { key: 'k1', value: 'v1' },
        { key: 'k2', value: 'v2' },
      ] as any),
    ).resolves.toEqual(expect.objectContaining({ updated: 2 }));
  });
});
