import { Module } from '@nestjs/common';
import { StorageAuthService } from './storage-auth.service';
import { StorageController } from './storage.controller';
import { StorageInternalAuthGuard } from './storage-internal-auth.guard';
import { StorageService } from './storage.service';

@Module({
  controllers: [StorageController],
  providers: [StorageService, StorageAuthService, StorageInternalAuthGuard],
  exports: [StorageService],
})
export class StorageModule {}
