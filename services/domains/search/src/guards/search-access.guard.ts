import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SearchAccessService } from './search-access.service';

@Injectable()
export class SearchAccessGuard implements CanActivate {
  constructor(private readonly searchAccessService: SearchAccessService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    this.searchAccessService.assertAuthorized(
      request.headers as Record<string, string | string[] | undefined>,
    );
    return true;
  }
}
