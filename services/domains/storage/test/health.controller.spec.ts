import { HealthController } from '../src/health.controller';
import { StorageService } from '../src/storage.service';

describe('HealthController', () => {
  it('returns service and dependency health flags', () => {
    const storageService: Pick<StorageService, 'isStorageConfigured' | 'isDbConfigured'> = {
      isStorageConfigured: jest.fn().mockReturnValue(true),
      isDbConfigured: jest.fn().mockReturnValue(true),
    };
    const controller = new HealthController(storageService as StorageService);

    const result = controller.health();

    expect(result).toEqual({
      status: 'ok',
      service: 'storage',
      storageConfigured: true,
      dbConfigured: true,
    });
  });
});
