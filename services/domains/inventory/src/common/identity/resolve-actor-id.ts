import { UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

function readHeader(req: Request, headerName: string): string | undefined {
  const value = req.headers[headerName];
  if (Array.isArray(value)) {
    return value.find((entry) => typeof entry === 'string' && entry.trim().length > 0)?.trim();
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return undefined;
}

export type RequestActorIdentity = {
  actorId: string;
  authUserId?: string;
};

const UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string | undefined): value is string {
  return Boolean(value && UUID_V4_OR_V7_REGEX.test(value));
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payloadB64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padding = payloadB64.length % 4;
    const normalized = payloadB64 + (padding ? '='.repeat(4 - padding) : '');
    const payloadJson = Buffer.from(normalized, 'base64').toString('utf8');
    const parsed = JSON.parse(payloadJson);
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function resolveActorIdFromAuthorization(req: Request): string | undefined {
  const authHeader = readHeader(req, 'authorization');
  if (!authHeader) return undefined;

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return undefined;

  const payload = decodeJwtPayload(match[1]);
  if (!payload) return undefined;

  const activeActorId = typeof payload.activeActorId === 'string' ? payload.activeActorId.trim() : '';
  if (isUuid(activeActorId)) return activeActorId;

  const actorId = typeof payload.actorId === 'string' ? payload.actorId.trim() : '';
  if (isUuid(actorId)) return actorId;

  return undefined;
}

export function resolveActorIdentity(req: Request): RequestActorIdentity {
  // ExtractUserIdMiddleware has already decoded JWT and set x-actor-id header.
  // Prefer that over re-decoding (simpler, faster, single source of truth).
  const headerActorId = readHeader(req, 'x-actor-id');
  if (headerActorId && isUuid(headerActorId)) {
    return {
      actorId: headerActorId,
      authUserId: readHeader(req, 'x-auth-user-id'),
    };
  }

  // Fallback: try to extract from JWT if header is missing (e.g., from direct auth service calls)
  const jwtActorId = resolveActorIdFromAuthorization(req);
  if (jwtActorId && isUuid(jwtActorId)) {
    return {
      actorId: jwtActorId,
      authUserId: readHeader(req, 'x-auth-user-id'),
    };
  }

  // Last resort: use x-user-id
  const fallbackActorId = readHeader(req, 'x-user-id');
  if (fallbackActorId && isUuid(fallbackActorId)) {
    return {
      actorId: fallbackActorId,
      authUserId: readHeader(req, 'x-auth-user-id'),
    };
  }

  // UNAUTHORIZED: No valid actor id from any source
  console.log('[resolve-actor-id] 🚨 UNAUTHORIZED', {
    headerActorId: headerActorId ? '✓' : '✗',
    jwtActorId: jwtActorId ? '✓' : '✗',
    fallbackActorId: fallbackActorId ? '✓' : '✗',
    authHeader: readHeader(req, 'authorization') ? '✓' : '✗',
  });
  throw new UnauthorizedException('Valid actor id is required via x-actor-id or Authorization actor claim');
}

export function resolveActorId(req: Request): string {
  return resolveActorIdentity(req).actorId;
}
