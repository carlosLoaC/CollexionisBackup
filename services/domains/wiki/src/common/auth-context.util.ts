import { Logger, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

const UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getHeaderAsString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

function getAuthorizationHeader(req: Request): string | undefined {
  return getHeaderAsString(req.headers.authorization)?.trim();
}

function getActorHeader(req: Request): string | undefined {
  return getHeaderAsString(req.headers['x-actor-id'])?.trim();
}

function isUuid(value: string | undefined): value is string {
  return Boolean(value && UUID_V4_OR_V7_REGEX.test(value));
}

function getBearerToken(authorization: string): string {
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    throw new UnauthorizedException('Invalid authorization bearer format');
  }
  return match[1].trim();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractTokenActorId(authorization: string): string | undefined {
  const token = getBearerToken(authorization);
  const payload = decodeJwtPayload(token);
  if (!payload) {
    throw new UnauthorizedException('Invalid JWT payload');
  }

  const actorId = String(payload.activeActorId || payload.actorId || '').trim();
  if (!actorId) return undefined;
  if (!isUuid(actorId)) {
    throw new UnauthorizedException('JWT actor claim is invalid');
  }
  return actorId;
}

function assertCanonicalActorConsistency(authorization: string, actorId: string) {
  const tokenActorId = extractTokenActorId(authorization);
  if (tokenActorId && tokenActorId !== actorId) {
    throw new UnauthorizedException('Actor identity mismatch between token and x-actor-id');
  }
}

export function resolveRequiredActorIdFromRequest(req: Request, logger: Logger, context: string): string {
  const authorization = getAuthorizationHeader(req);
  if (!authorization) {
    logger.error(`[${context}] Missing authorization header`);
    throw new UnauthorizedException('Authorization is required');
  }

  const actorId = getActorHeader(req);
  if (!isUuid(actorId)) {
    logger.error(`[${context}] Missing or invalid x-actor-id header`);
    throw new UnauthorizedException('Valid actor id (x-actor-id UUID) is required');
  }

  assertCanonicalActorConsistency(authorization, actorId);

  return actorId;
}

export function resolveOptionalActorIdFromRequest(req: Request, logger: Logger, context: string): string | undefined {
  const authorization = getAuthorizationHeader(req);
  const actorId = getActorHeader(req);

  if (!authorization && !actorId) return undefined;
  if (!authorization) {
    logger.error(`[${context}] Missing authorization header`);
    throw new UnauthorizedException('Authorization is required when x-actor-id is present');
  }
  if (!actorId) {
    logger.error(`[${context}] Missing x-actor-id header`);
    throw new UnauthorizedException('Actor id (x-actor-id) is required when authorization is present');
  }

  if (!isUuid(actorId)) {
    logger.error(`[${context}] Invalid x-actor-id header`);
    throw new UnauthorizedException('Valid actor id (x-actor-id UUID) is required when authorization is present');
  }

  assertCanonicalActorConsistency(authorization, actorId);

  return actorId;
}
