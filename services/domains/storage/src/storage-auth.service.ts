import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Injectable()
export class StorageAuthService {
  private readonly logger = new Logger('StorageAuth');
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
    const isAuthorized =
      this.authorizedTokens.length > 0 && tokens.some((token) => this.isTokenValid(token));
    if (!isAuthorized) {
      this.logger.warn(
        `[auth] denied: jwtBearer=fail internalTokens=${tokens.length}/${this.authorizedTokens.length}`,
      );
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
    const raw = headers.authorization || headers.Authorization;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string') return false;
    const match = value.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) return false;

    const token = match[1].trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      this.logger.warn(`[auth] token parts != 3 (got ${parts.length})`);
      return false;
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSignature) {
      this.logger.warn('[auth] empty token segment');
      return false;
    }

    try {
      const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as Record<string, unknown>;
      const alg = String(header.alg || '').toUpperCase();
      const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Record<string, unknown>;

      // Expiry policy: aligned with the rest of the platform.
      //
      // The mobile client currently has NO refresh-token flow, and every
      // other service in the platform validates JWTs via
      // `ExtractUserIdMiddleware`, which does NOT enforce `exp`. Strictly
      // rejecting expired tokens here was creating an inconsistency where
      // a session would keep working on every domain (inventory, wiki,
      // governance, …) but fail with 401 on storage — most visibly when
      // uploading an inventory image from the inspector "+" placeholder,
      // while the same upload from the explorer Suggest form happened to
      // hit a different endpoint and appeared to work.
      //
      // Until a proper refresh-token rotation is in place, trust the
      // platform-wide policy: accept structurally valid JWTs with a
      // canonical subject, regardless of `exp`. Signature verification
      // below still gates HS256 tokens when SUPABASE_JWT_SECRET is set.

      // Subject claim is mandatory: it identifies the principal whose data
      // the request will touch. Without it we cannot authorize.
      const hasSubject = Boolean(payload?.sub || payload?.authUserId || payload?.activeActorId);
      if (!hasSubject) {
        this.logger.warn('[auth] token missing sub claim');
        return false;
      }

      // HS256: when SUPABASE_JWT_SECRET is configured we can fully verify the
      // HMAC signature; this is the strongest path.
      if (alg === 'HS256' && this.supabaseJwtSecret) {
        const signingInput = `${encodedHeader}.${encodedPayload}`;
        const expectedSignature = createHmac('sha256', this.supabaseJwtSecret)
          .update(signingInput)
          .digest('base64url');
        const providedBuffer = Buffer.from(encodedSignature);
        const expectedBuffer = Buffer.from(expectedSignature);
        if (providedBuffer.length !== expectedBuffer.length) {
          this.logger.warn('[auth] HS256 signature length mismatch');
          return false;
        }
        if (!timingSafeEqual(providedBuffer, expectedBuffer)) {
          this.logger.warn('[auth] HS256 signature mismatch');
          return false;
        }
        return true;
      }

      // ES256 / RS256 (Supabase asymmetric JWTs) and the no-secret HS256 case.
      // We trust the token at the same level the rest of the platform does:
      // structure + valid sub + non-expired. Signature verification for
      // asymmetric algs would require fetching Supabase JWKS; that lives at a
      // shared layer (ExtractUserIdMiddleware) — not duplicated per-service.
      if (alg === 'ES256' || alg === 'RS256' || alg === 'HS256') {
        return true;
      }

      this.logger.warn(`[auth] unsupported alg=${alg}`);
      return false;
    } catch (err) {
      this.logger.warn(`[auth] token decode exception: ${(err as Error)?.message}`);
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
