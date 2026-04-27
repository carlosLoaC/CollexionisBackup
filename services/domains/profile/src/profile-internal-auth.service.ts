import { Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class ProfileInternalAuthService {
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

    const token = this.getBearerToken(headers);
    const isAuthorized = this.isTokenValid(token);
    if (!isAuthorized) {
      throw new UnauthorizedException('Unauthorized');
    }
  }

  private getBearerToken(headers: Record<string, string | string[] | undefined>): string {
    const getHeaderValue = (name: string): string | undefined => {
      const value = headers[name] || headers[name.toLowerCase()];
      if (Array.isArray(value)) return value[0];
      return typeof value === 'string' ? value : undefined;
    };

    const authorization = getHeaderValue('authorization')?.trim();
    const match = authorization ? /^Bearer\s+(.+)$/i.exec(authorization) : null;
    const token = match?.[1]?.trim();
    if (!token) {
      throw new UnauthorizedException('Unauthorized');
    }
    return token;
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
