import { UnauthorizedException } from '@nestjs/common';
import { WishlistController } from '../../src/wishlist/wishlist.controller';

const ACTOR_ID = '13f28f62-4477-4786-a24e-a42fbf32f5c6';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('WishlistController', () => {
  const serviceMock: any = {
    getMyWishlist: jest.fn(),
    getQuota: jest.fn(),
    isInWishlist: jest.fn(),
    getUsersWithTargetInWishlist: jest.fn(),
    addToWishlist: jest.fn(),
    updateNotes: jest.fn(),
    updateTrackerConfig: jest.fn(),
    processMarketActivation: jest.fn(),
    removeFromWishlist: jest.fn(),
  };

  const req = {
    headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
  } as any;
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, SYSTEM_API_KEY: 'sys-key-1' };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('requires actor header for actor-scoped endpoints', async () => {
    const controller = new WishlistController(serviceMock);
    await expect(controller.getMyWishlist({ headers: {} } as any)).rejects.toThrow(UnauthorizedException);
    await expect(controller.getMyWishlist({ headers: { 'x-actor-id': ACTOR_ID } } as any)).rejects.toThrow(UnauthorizedException);
  });

  it('delegates actor-scoped endpoints', async () => {
    const controller = new WishlistController(serviceMock);
    serviceMock.getMyWishlist.mockResolvedValueOnce([{ id: 'w1' }]);
    serviceMock.getQuota.mockResolvedValueOnce({ limit: 100, used: 1 });
    serviceMock.isInWishlist.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    serviceMock.getUsersWithTargetInWishlist.mockResolvedValue([{ actorId: 'a2' }]);
    serviceMock.addToWishlist.mockResolvedValueOnce({ id: 'w2' });
    serviceMock.updateNotes.mockResolvedValueOnce({ id: 'w2', notes: 'ok' });
    serviceMock.updateTrackerConfig.mockResolvedValueOnce({ id: 'w2' });
    serviceMock.removeFromWishlist.mockResolvedValueOnce(undefined);

    await expect(controller.getMyWishlist(req)).resolves.toEqual({ data: [{ id: 'w1' }] });
    await expect(controller.getMyWishlistQuota(req)).resolves.toEqual({ limit: 100, used: 1 });
    await expect(controller.checkWishlistTarget(req, 'item', 'x1')).resolves.toEqual({ inWishlist: true });
    await expect(controller.checkWishlist(req, 'x1')).resolves.toEqual({ inWishlist: false });
    await expect(controller.getUsersWithTarget('item', 'x1')).resolves.toEqual({ data: [{ actorId: 'a2' }] });
    await expect(controller.getUsersWithItem('x1')).resolves.toEqual({ data: [{ actorId: 'a2' }] });
    await expect(controller.addToWishlist(req, { targetType: 'item', targetId: 'x1' } as any)).resolves.toEqual({ id: 'w2' });
    await expect(controller.updateNotes(req, 'w2', { notes: 'ok' })).resolves.toEqual({ id: 'w2', notes: 'ok' });
    await expect(controller.updateTrackerConfig(req, 'w2', { notify: true } as any)).resolves.toEqual({ id: 'w2' });
    await expect(controller.removeFromWishlist(req, 'w2')).resolves.toEqual({ success: true });
  });

  it('validates system key for internal process endpoint', async () => {
    const controller = new WishlistController(serviceMock);
    serviceMock.processMarketActivation.mockResolvedValueOnce({ processed: 1 });

    await expect(controller.processMarketActivation('bad-key', { targetType: 'item', targetId: 'x' } as any)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(controller.processMarketActivation('sys-key-1', { targetType: 'item', targetId: 'x' } as any)).resolves.toEqual(
      { processed: 1 },
    );

    process.env.SYSTEM_API_KEY = '';
    await expect(controller.processMarketActivation('sys-key-1', { targetType: 'item', targetId: 'x' } as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
