import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class ServiceAuthGuard implements CanActivate {
  private readonly expectedSystemKey = (process.env.SYSTEM_API_KEY || '').trim();
  private readonly expectedServiceToken = (process.env.SERVICE_TOKEN_INTERNAL || '').trim();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const authContext = this.extractAuthContext(request);

    if (!this.expectedSystemKey && !this.expectedServiceToken) {
      throw new Error('At least one internal auth secret must be configured (SYSTEM_API_KEY or SERVICE_TOKEN_INTERNAL)');
    }

    if (!authContext.providedToken) {
      throw new UnauthorizedException('Missing internal auth header (x-system-key, x-system-api-key, or x-service-token)');
    }

    if (!authContext.expectedToken || !this.isTimingSafeMatch(authContext.providedToken, authContext.expectedToken)) {
      throw new ForbiddenException('Invalid internal service credential');
    }

    return true;
  }

  private extractAuthContext(request: Request): {
    providedToken?: string;
    expectedToken?: string;
  } {
    const systemKey = this.readHeaderValue(request, 'x-system-key');
    if (systemKey) {
      return { providedToken: systemKey, expectedToken: this.expectedSystemKey };
    }

    const systemApiKey = this.readHeaderValue(request, 'x-system-api-key');
    if (systemApiKey) {
      return { providedToken: systemApiKey, expectedToken: this.expectedSystemKey };
    }

    const serviceToken = this.readHeaderValue(request, 'x-service-token');
    if (serviceToken) {
      return { providedToken: serviceToken, expectedToken: this.expectedServiceToken };
    }

    return {};
  }

  private readHeaderValue(request: Request, headerName: string): string | undefined {
    const header = request.headers[headerName];
    if (typeof header !== 'string') {
      return undefined;
    }

    const trimmed = header.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private isTimingSafeMatch(provided: string, expected: string): boolean {
    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);

    if (providedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    try {
      return timingSafeEqual(providedBuffer, expectedBuffer);
    } catch {
      return false;
    }
  }
}
