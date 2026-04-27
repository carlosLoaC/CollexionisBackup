import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Injectable()
export class StorageAuthService {
  private readonly supabaseJwtSecret = (process.env.SUPABASE_JWT_SECRET || '').trim();
  private readonly authorizedTokens = [
    process.env.SERVICE_SECRET,
    process.env.SERVICE_TOKEN_INTERNAL,
    process.env.SYSTEM_API_KEY,
  ]
    .filter((token): token is string => Boolean(token && token.trim()))
    .map((token) => token.trim());

  getInternalAuthSummary(): string {
    return this.authorizedTokens.length > 0
      ? `enabled (${this.authorizedTokens.length} key(s))`
      : 'disabled (no keys configured)';
  }

  assertAuthorized(headers: Record<string, string | string[] | undefined>) {
    if (this.hasValidJwtBearer(headers)) {
      return;
    }

    const tokens = this.getAuthTokens(headers);
    if (this.authorizedTokens.length === 0) {
      throw new UnauthorizedException('Unauthorized');
    }

    const isAuthorized = tokens.some((token) => this.isTokenValid(token));
    if (!isAuthorized) {
      throw new UnauthorizedException('Unauthorized');
    }
  }

  private isTokenValid(token: string): boolean {
    try {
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
    } catch {
      return false;
    }
  }

  private hasValidJwtBearer(headers: Record<string, string | string[] | undefined>): boolean {
    if (!this.supabaseJwtSecret) return false;

    const raw = headers.authorization || headers.Authorization;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string') return false;
    const match = value.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) return false;

    const token = match[1].trim();
    const parts = token.split('.');
    if (parts.length !== 3) return false;

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSignature) return false;

    try {
      const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as Record<string, unknown>;
      if (String(header.alg || '').toUpperCase() !== 'HS256') {
        return false;
      }

      const signingInput = `${encodedHeader}.${encodedPayload}`;
      const expectedSignature = createHmac('sha256', this.supabaseJwtSecret)
        .update(signingInput)
        .digest('base64url');

      const providedBuffer = Buffer.from(encodedSignature);
      const expectedBuffer = Buffer.from(expectedSignature);
      if (providedBuffer.length !== expectedBuffer.length) return false;
      if (!timingSafeEqual(providedBuffer, expectedBuffer)) return false;

      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
      if (typeof payload.exp === 'number') {
        const nowEpoch = Math.floor(Date.now() / 1000);
        if (payload.exp <= nowEpoch) return false;
      }
      return Boolean(payload?.sub || payload?.authUserId || payload?.activeActorId);
    } catch {
      return false;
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
}
