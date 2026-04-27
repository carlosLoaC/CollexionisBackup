import { ExecutionContext } from '@nestjs/common';
import { getUserFromContext } from '../../src/decorators/get-user.decorator';

describe('GetUser decorator', () => {
  it('returns undefined when request has no user', () => {
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as unknown as ExecutionContext;

    expect(getUserFromContext(undefined, ctx)).toBeUndefined();
  });

  it('returns whole user when no property is requested', () => {
    const user = { sub: 's1', authUserId: 'a1', role: 'COLLECTOR' };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;

    expect(getUserFromContext(undefined, ctx)).toEqual(user);
  });

  it('returns specific user property when requested', () => {
    const user = { sub: 's1', authUserId: 'a1', role: 'COLLECTOR' };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;

    expect(getUserFromContext('authUserId', ctx)).toBe('a1');
  });
});
