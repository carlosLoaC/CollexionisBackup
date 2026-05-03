import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Response as ExpressResponse, NextFunction, Request } from 'express';

/**
 * CRITICAL: Extract canonical actorId from JWT Authorization header
 * and set as x-actor-id header for controller access
 *
 * FIX FOR CONTEXT STICKING BUG IN MULTIPLE DEVICES:
 * Services were trying to read actor identity from headers,
 * but BFF only provides Authorization: Bearer {jwt}.
 * This middleware decodes JWT and extracts userId (sub claim)
 * and puts it in x-actor-id header for all services to use.
 *
 * MUST BE REGISTERED AS THE FIRST MIDDLEWARE IN app.module.ts
 */

function base64UrlDecode(str: string): string {
  let output = str.replace(/-/g, '+').replace(/_/g, '/');
  switch (output.length % 4) {
    case 0:
      break;
    case 2:
      output += '==';
      break;
    case 3:
      output += '=';
      break;
    default:
      throw new Error('invalid base64url string');
  }
  return Buffer.from(output, 'base64').toString('utf-8');
}

function decodeJWT(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const decoded = base64UrlDecode(parts[1]);
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

const UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_V4_OR_V7_REGEX.test(value));
}

@Injectable()
export class ExtractUserIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('ExtractUserIdMiddleware');

  async use(req: Request, res: ExpressResponse, next: NextFunction) {
    const authHeader = req.headers.authorization;
    // Quiet keep-alive / observability paths to avoid log spam from
    // anti-sleep pings and platform health checks.
    const url = (req.originalUrl || req.url || '').split('?')[0];
    const isQuietPath = /^\/(health|metrics|ready|live|status|favicon\.ico|robots\.txt)/i.test(url);

    if (!authHeader) {
      if (!isQuietPath) {
        this.logger.debug?.('[auth] No Authorization header');
      }
      return next();
    }

    // Extract Bearer token
    const bearer = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearer || !bearer[1]) {
      this.logger.debug?.('[auth] Invalid Authorization header format');
      return next();
    }

    const token = bearer[1];
    const payload = decodeJWT(token);

    if (!payload) {
      this.logger.error('[auth] ❌ Failed to decode JWT token');
      return next();
    }

    const authUserId = typeof payload.authUserId === 'string' ? payload.authUserId.trim() : '';
    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const jwtActorId = typeof payload.activeActorId === 'string'
      ? payload.activeActorId.trim()
      : (typeof payload.actorId === 'string' ? payload.actorId.trim() : '');

    const headerActorId = (() => {
      const raw = req.headers['x-actor-id'];
      if (typeof raw === 'string') return raw.trim();
      if (Array.isArray(raw)) {
        const first = raw.find((entry) => typeof entry === 'string' && entry.trim().length > 0);
        return first ? first.trim() : '';
      }
      return '';
    })();

    const canonicalActorId = isUuid(jwtActorId)
      ? jwtActorId
      : (isUuid(headerActorId) ? headerActorId : '');

    if (!canonicalActorId) {
      this.logger.warn('[auth] ⚠️  Missing canonical actorId (activeActorId/actorId/x-actor-id)');
      return next();
    }

    // Actor identity for ownership/session reads and writes.
    (req.headers as any)['x-actor-id'] = canonicalActorId;
    const resolvedAuthUserId = authUserId || sub;
    if (resolvedAuthUserId) {
      (req.headers as any)['x-auth-user-id'] = resolvedAuthUserId;
    }

    this.logger.log('[auth] ✅ Extracted user ids from JWT:', {
      actorId: canonicalActorId.substring(0, 8) + '...',
      authUserId: resolvedAuthUserId ? resolvedAuthUserId.substring(0, 8) + '...' : 'none',
      tokenParts: token.split('.').length,
    });

    next();
  }
}
