import { AdministrationController } from './administration.controller';

describe('AdministrationController', () => {
  const serviceMock: any = {
    listSystemSettings: jest.fn(),
    getSystemSetting: jest.fn(),
    upsertSystemSetting: jest.fn(),
    updateSystemSetting: jest.fn(),
    deleteSystemSetting: jest.fn(),
    bulkUpsertSystemSettings: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('delegates system settings operations', async () => {
    const controller = new AdministrationController(serviceMock);
    serviceMock.listSystemSettings.mockResolvedValueOnce({ items: [] });
    serviceMock.getSystemSetting.mockResolvedValueOnce({ key: 'k1' });
    serviceMock.upsertSystemSetting.mockResolvedValueOnce({ key: 'k1', value: 'v1' });
    serviceMock.updateSystemSetting.mockResolvedValueOnce({ key: 'k1', value: 'v2' });
    serviceMock.deleteSystemSetting.mockResolvedValueOnce({ ok: true });
    serviceMock.bulkUpsertSystemSettings.mockResolvedValueOnce({ updated: 2 });

    await expect(controller.listSystemSettings({ page: 1, limit: 10 } as any)).resolves.toEqual({ items: [] });
    await expect(controller.getSystemSetting('k1')).resolves.toEqual({ key: 'k1' });
    await expect(controller.upsertSystemSetting('k1', { value: 'v1' } as any)).resolves.toEqual({ key: 'k1', value: 'v1' });
    await expect(controller.updateSystemSetting('k1', { value: 'v2' } as any)).resolves.toEqual({ key: 'k1', value: 'v2' });
    await expect(controller.deleteSystemSetting('k1')).resolves.toEqual({ ok: true });
    await expect(controller.bulkUpsertSystemSettings({ settings: [{ key: 'a', value: 1 }] as any })).resolves.toEqual({ updated: 2 });

    expect(serviceMock.listSystemSettings).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10 }));
    expect(serviceMock.getSystemSetting).toHaveBeenCalledWith('k1');
    expect(serviceMock.upsertSystemSetting).toHaveBeenCalledWith('k1', expect.any(Object));
    expect(serviceMock.updateSystemSetting).toHaveBeenCalledWith('k1', expect.any(Object));
    expect(serviceMock.deleteSystemSetting).toHaveBeenCalledWith('k1');
    expect(serviceMock.bulkUpsertSystemSettings).toHaveBeenCalledWith(expect.any(Array));
  });
});
