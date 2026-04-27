import { Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class EmailInternalAuthService {
  private readonly authorizedTokens = [
    process.env.SERVICE_SECRET,
    process.env.SERVICE_TOKEN_INTERNAL,
    process.env.SYSTEM_API_KEY,
  ]
    .filter((token): token is string => Boolean(token && token.trim()))
    .map((token) => token.trim());

  assertAuthorized(headers: Record<string, string | string[] | undefined>) {
    if (this.authorizedTokens.length === 0) {
      throw new UnauthorizedException('Unauthorized');
    }

    const tokens = this.getAuthTokens(headers);
    const isAuthorized = tokens.some((token) => this.isTokenValid(token));
    if (!isAuthorized) {
      throw new UnauthorizedException('Unauthorized');
    }
  }

  private getAuthTokens(headers: Record<string, string | string[] | undefined>): string[] {
    const getHeaderValue = (name: string): string | undefined => {
      const value = headers[name] || headers[name.toLowerCase()];
      if (Array.isArray(value)) return value[0];
      return typeof value === 'string' ? value : undefined;
    };

    const serviceToken = getHeaderValue('x-service-token')?.trim();
    const systemApiKey = getHeaderValue('x-system-api-key')?.trim();
    const systemKey = getHeaderValue('x-system-key')?.trim();

    const tokens: string[] = [];
    if (serviceToken) tokens.push(serviceToken);
    if (systemApiKey) tokens.push(systemApiKey);
    if (systemKey) tokens.push(systemKey);
    return tokens;
  }

  private isTokenValid(token: string): boolean {
    for (const authorizedToken of this.authorizedTokens) {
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
