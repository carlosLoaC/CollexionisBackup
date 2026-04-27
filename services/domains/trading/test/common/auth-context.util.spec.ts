import { Logger, UnauthorizedException } from '@nestjs/common';
import { resolveActorIdFromRequest } from '../../src/common/auth-context.util';

const uuidA = '123e4567-e89b-42d3-a456-426614174000';
const uuidB = '123e4567-e89b-42d3-a456-426614174001';

const makeJwt = (payload: Record<string, unknown>) => {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
};

describe('resolveActorIdFromRequest', () => {
  let logger: Logger;

  beforeEach(() => {
    logger = { error: jest.fn() } as unknown as Logger;
  });

  it('throws when authorization header is missing', () => {
    const req: any = { headers: { 'x-actor-id': uuidA } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow(UnauthorizedException);
    expect((logger.error as unknown as jest.Mock).mock.calls[0][0]).toContain('Missing authorization header');
  });

  it('throws when x-actor-id is missing or invalid', () => {
    const req: any = { headers: { authorization: 'Bearer token' } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow(UnauthorizedException);
    expect((logger.error as unknown as jest.Mock).mock.calls[0][0]).toContain('Missing or invalid x-actor-id header');
  });

  it('throws on invalid bearer format', () => {
    const req: any = { headers: { authorization: 'Basic abc', 'x-actor-id': uuidA } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow('Invalid authorization bearer format');
  });

  it('throws when jwt payload cannot be decoded', () => {
    const req: any = { headers: { authorization: 'Bearer not.a.jwt', 'x-actor-id': uuidA } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow('Invalid JWT payload');
  });

  it('throws when token actor claim is not a uuid', () => {
    const token = makeJwt({ actorId: 'not-a-uuid' });
    const req: any = { headers: { authorization: `Bearer ${token}`, 'x-actor-id': uuidA } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow('JWT actor claim is invalid');
  });

  it('throws when x-actor-id and token actor claim mismatch', () => {
    const token = makeJwt({ actorId: uuidB });
    const req: any = { headers: { authorization: `Bearer ${token}`, 'x-actor-id': uuidA } };

    expect(() => resolveActorIdFromRequest(req, logger, 'ctx')).toThrow(
      'Actor identity mismatch between token and x-actor-id',
    );
  });

  it('returns actor id when headers and jwt actor claim match', () => {
    const token = makeJwt({ activeActorId: uuidA });
    const req: any = { headers: { authorization: `Bearer ${token}`, 'x-actor-id': uuidA } };

    expect(resolveActorIdFromRequest(req, logger, 'ctx')).toBe(uuidA);
  });

  it('returns actor id when token has no actor claim', () => {
    const token = makeJwt({ sub: 'user-1' });
    const req: any = { headers: { authorization: `Bearer ${token}`, 'x-actor-id': uuidA } };

    expect(resolveActorIdFromRequest(req, logger, 'ctx')).toBe(uuidA);
  });
});
