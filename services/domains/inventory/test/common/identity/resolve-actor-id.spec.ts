import { UnauthorizedException } from '@nestjs/common';
import { resolveActorId, resolveActorIdentity } from '../../../src/common/identity/resolve-actor-id';

describe('resolveActorIdentity', () => {
  const ACTOR_ID = '0d760834-60c5-4de5-b1fb-b371294a7f28';
  const OTHER_ACTOR_ID = 'f7f3cb18-9c48-4bbf-b854-cf959fcb3ea6';

  const makeReq = (headers: Record<string, any>) => ({ headers } as any);

  const encodeJwt = (payload: Record<string, unknown>) => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${header}.${body}.sig`;
  };

  it('prefers x-actor-id and includes x-auth-user-id', () => {
    const req = makeReq({ 'x-actor-id': ACTOR_ID, 'x-auth-user-id': 'auth-9' });

    expect(resolveActorIdentity(req)).toEqual({ actorId: ACTOR_ID, authUserId: 'auth-9' });
  });

  it('resolves actor from authorization activeActorId, then actorId', () => {
    const token1 = encodeJwt({ activeActorId: ACTOR_ID });
    const token2 = encodeJwt({ actorId: OTHER_ACTOR_ID });

    expect(resolveActorId(makeReq({ authorization: `Bearer ${token1}` }))).toBe(ACTOR_ID);
    expect(resolveActorId(makeReq({ authorization: `Bearer ${token2}` }))).toBe(OTHER_ACTOR_ID);
  });

  it('falls back to x-user-id when no actor in auth token', () => {
    const badToken = 'a.b';
    const req = makeReq({ authorization: `Bearer ${badToken}`, 'x-user-id': ACTOR_ID });

    expect(resolveActorId(req)).toBe(ACTOR_ID);
  });

  it('handles array headers and throws when no identity is present', () => {
    const req = makeReq({
      'x-actor-id': [' ', ACTOR_ID],
      authorization: ['Bearer bad', 'Bearer also-bad'],
    });
    expect(resolveActorId(req)).toBe(ACTOR_ID);

    expect(() => resolveActorIdentity(makeReq({}))).toThrow(UnauthorizedException);
  });
});
