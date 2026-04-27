import { ExecutionContext } from '@nestjs/common';
import { SearchAccessGuard } from '../../src/guards/search-access.guard';

describe('SearchAccessGuard', () => {
  it('delegates header authorization and returns true', () => {
    const assertAuthorized = jest.fn();
    const guard = new SearchAccessGuard({ assertAuthorized } as any);
    const headers = { authorization: 'Bearer token', 'x-actor-id': 'actor-1' };

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers }),
      }),
    } as ExecutionContext;

    expect(guard.canActivate(context)).toBe(true);
    expect(assertAuthorized).toHaveBeenCalledWith(headers);
  });
});
