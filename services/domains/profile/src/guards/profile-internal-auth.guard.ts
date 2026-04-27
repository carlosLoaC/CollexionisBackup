import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ProfileInternalAuthService } from '../profile-internal-auth.service';

@Injectable()
export class ProfileInternalAuthGuard implements CanActivate {
  constructor(private readonly profileInternalAuthService: ProfileInternalAuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    this.profileInternalAuthService.assertAuthorized(
      request.headers as Record<string, string | string[] | undefined>,
    );
    return true;
  }
}
