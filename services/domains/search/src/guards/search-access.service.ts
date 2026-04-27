import { Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class SearchAccessService {
  private readonly authorizedInternalTokens = [
    process.env.SERVICE_SECRET,
    process.env.SERVICE_TOKEN_INTERNAL,
    process.env.SYSTEM_API_KEY,
  ]
    .filter((token): token is string => Boolean(token && token.trim()))
    .map((token) => token.trim());

  assertAuthorized(headers: Record<string, string | string[] | undefined>) {
    if (this.isInternalRequestAuthorized(headers)) {
      return;
    }

    if (this.hasUserRequestContext(headers)) {
      return;
    }

    throw new UnauthorizedException('Unauthorized');
  }

  private isInternalRequestAuthorized(headers: Record<string, string | string[] | undefined>) {
    if (this.authorizedInternalTokens.length === 0) {
      return false;
    }

    const tokens = this.getInternalTokens(headers);
    return tokens.some((token) => this.isTokenValid(token));
  }

  private hasUserRequestContext(headers: Record<string, string | string[] | undefined>) {
    const authorization = this.getHeaderValue(headers, 'authorization')?.trim() || '';
    const actorId = this.getHeaderValue(headers, 'x-actor-id')?.trim() || '';
    return authorization.toLowerCase().startsWith('bearer ') && actorId.length > 0;
  }

  private getInternalTokens(headers: Record<string, string | string[] | undefined>): string[] {
    const serviceToken = this.getHeaderValue(headers, 'x-service-token')?.trim();
    const systemApiKey = this.getHeaderValue(headers, 'x-system-api-key')?.trim();
    const systemKey = this.getHeaderValue(headers, 'x-system-key')?.trim();

    const tokens: string[] = [];
    if (serviceToken) tokens.push(serviceToken);
    if (systemApiKey) tokens.push(systemApiKey);
    if (systemKey) tokens.push(systemKey);
    return tokens;
  }

  private getHeaderValue(
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ): string | undefined {
    const value = headers[name] || headers[name.toLowerCase()];
    if (Array.isArray(value)) return value[0];
    return typeof value === 'string' ? value : undefined;
  }

  private isTokenValid(token: string): boolean {
    for (const authorizedToken of this.authorizedInternalTokens) {
      if (token.length !== authorizedToken.length) continue;

      try {
        if (timingSafeEqual(Buffer.from(token), Buffer.from(authorizedToken))) {
          return true;
        }
      } catch {
        continue;
      }
    }

    return false;
  }
}
