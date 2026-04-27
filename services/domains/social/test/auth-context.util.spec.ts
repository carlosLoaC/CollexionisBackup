import { Logger, UnauthorizedException } from '@nestjs/common';
import { resolveOptionalActorIdFromRequest, resolveRequiredActorIdFromRequest } from '../src/common/auth-context.util';

const ACTOR_ID = '0d760834-60c5-4de5-b1fb-b371294a7f28';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('social auth context util', () => {
  const logger = new Logger('test');

  it('requires authorization and actor id for required resolver', () => {
    const reqMissingAuthorization = { headers: { 'x-actor-id': ACTOR_ID } } as any;
    const reqMissingActor = { headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }) } } as any;

    expect(() => resolveRequiredActorIdFromRequest(reqMissingAuthorization, logger, 'social')).toThrow(
      UnauthorizedException,
    );
    expect(() => resolveRequiredActorIdFromRequest(reqMissingActor, logger, 'social')).toThrow(
      UnauthorizedException,
    );
  });

  it('returns actor id when required resolver has both headers', () => {
    const req = { headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID } } as any;
    expect(resolveRequiredActorIdFromRequest(req, logger, 'social')).toBe(ACTOR_ID);
  });

  it('allows anonymous optional resolver when both headers are absent', () => {
    const req = { headers: {} } as any;
    expect(resolveOptionalActorIdFromRequest(req, logger, 'social')).toBeUndefined();
  });

  it('rejects partial optional resolver context and accepts full context', () => {
    const missingAuthorization = { headers: { 'x-actor-id': ACTOR_ID } } as any;
    const missingActor = { headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }) } } as any;
    const full = {
      headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
    } as any;

    expect(() => resolveOptionalActorIdFromRequest(missingAuthorization, logger, 'social')).toThrow(
      UnauthorizedException,
    );
    expect(() => resolveOptionalActorIdFromRequest(missingActor, logger, 'social')).toThrow(
      UnauthorizedException,
    );
    expect(resolveOptionalActorIdFromRequest(full, logger, 'social')).toBe(ACTOR_ID);
  });
});
