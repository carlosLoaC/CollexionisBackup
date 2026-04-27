import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { StorageAuthService } from './storage-auth.service';

@Injectable()
export class StorageInternalAuthGuard implements CanActivate {
  constructor(private readonly storageAuthService: StorageAuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    this.storageAuthService.assertAuthorized(request.headers as Record<string, string | string[] | undefined>);
    return true;
  }
}
