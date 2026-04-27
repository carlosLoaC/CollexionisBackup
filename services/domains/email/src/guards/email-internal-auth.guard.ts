import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { EmailInternalAuthService } from '../email-internal-auth.service';

@Injectable()
export class EmailInternalAuthGuard implements CanActivate {
  constructor(private readonly emailInternalAuthService: EmailInternalAuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    this.emailInternalAuthService.assertAuthorized(
      request.headers as Record<string, string | string[] | undefined>,
    );
    return true;
  }
}
