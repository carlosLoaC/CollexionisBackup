import { Controller, Get } from '@nestjs/common';
import { StorageService } from './storage.service';

@Controller()
export class HealthController {
  constructor(private readonly storageService: StorageService) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'storage',
      storageConfigured: this.storageService.isStorageConfigured(),
      dbConfigured: this.storageService.isDbConfigured(),
    };
  }
}
