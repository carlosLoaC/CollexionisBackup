import { UnauthorizedException } from '@nestjs/common';
import { GiftsController } from '../../src/gifts/gifts.controller';

const ACTOR_ID = '4e3074eb-0a91-4e71-b7a4-e72a89e8d1f5';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('GiftsController', () => {
  const serviceMock: any = {
    getGiftsSent: jest.fn(),
    getGiftsReceived: jest.fn(),
    getGiftStats: jest.fn(),
    sendGift: jest.fn(),
    respondToGift: jest.fn(),
    cancelGift: jest.fn(),
  };

  const req = {
    headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('requires actor header', async () => {
    const controller = new GiftsController(serviceMock);
    await expect(controller.getGiftsSent({ headers: {} } as any)).rejects.toThrow(UnauthorizedException);
    await expect(controller.getGiftsSent({ headers: { 'x-actor-id': ACTOR_ID } } as any)).rejects.toThrow(UnauthorizedException);
  });

  it('delegates sent/received/stats endpoints', async () => {
    const controller = new GiftsController(serviceMock);
    serviceMock.getGiftsSent.mockResolvedValueOnce([{ id: 'g1' }]);
    serviceMock.getGiftsReceived.mockResolvedValueOnce([{ id: 'g2' }]);
    serviceMock.getGiftStats.mockResolvedValueOnce({ sent: 1, received: 1 });

    await expect(controller.getGiftsSent(req)).resolves.toEqual({ data: [{ id: 'g1' }] });
    await expect(controller.getGiftsReceived(req)).resolves.toEqual({ data: [{ id: 'g2' }] });
    await expect(controller.getGiftStats(req)).resolves.toEqual({ sent: 1, received: 1 });
  });

  it('delegates create/respond/cancel operations', async () => {
    const controller = new GiftsController(serviceMock);
    serviceMock.sendGift.mockResolvedValueOnce({ id: 'g3' });
    serviceMock.respondToGift.mockResolvedValueOnce({ id: 'g3', status: 'ACCEPTED' });
    serviceMock.cancelGift.mockResolvedValueOnce(undefined);

    await expect(controller.sendGift(req, { targetUserId: 'actor-2' } as any)).resolves.toEqual({ id: 'g3' });
    await expect(controller.respond(req, 'g3', { status: 'ACCEPTED' } as any)).resolves.toEqual(
      expect.objectContaining({ status: 'ACCEPTED' }),
    );
    await expect(controller.cancelGift(req, 'g3')).resolves.toEqual({ success: true });

    expect(serviceMock.sendGift).toHaveBeenCalledWith(expect.objectContaining({ userId: ACTOR_ID }));
    expect(serviceMock.respondToGift).toHaveBeenCalledWith('g3', ACTOR_ID, expect.any(Object));
    expect(serviceMock.cancelGift).toHaveBeenCalledWith('g3', ACTOR_ID);
  });

  it('rejects when authorization header is malformed', async () => {
    const controller = new GiftsController(serviceMock);
    const malformedReq = { headers: { 'x-actor-id': ACTOR_ID, authorization: 'BadFormat' } } as any;
    await expect(controller.getGiftsSent(malformedReq)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects when x-actor-id header is missing', async () => {
    const controller = new GiftsController(serviceMock);
    const noHeaderReq = { headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }) } } as any;
    await expect(controller.getGiftsSent(noHeaderReq)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects when JWT has no activeActorId claim and falls back to x-actor-id mismatch', async () => {
    const controller = new GiftsController(serviceMock);
    // When JWT payload is empty, extractTokenActorId returns undefined
    // Then fallback should verify x-actor-id with JWT actorId (which is undefined)
    const conflictReq = {
      headers: { 'x-actor-id': 'different-id', authorization: makeBearerJwt({}) },
    } as any;
    await expect(controller.getGiftsSent(conflictReq)).rejects.toThrow(UnauthorizedException);
  });

  it('delegates endpoints after successful actor resolution', async () => {
    const controller = new GiftsController(serviceMock);
    serviceMock.getGiftsSent.mockResolvedValueOnce([{ id: 'g1' }]);

    const result = await controller.getGiftsSent(req);

    expect(result).toEqual({ data: [{ id: 'g1' }] });
    expect(serviceMock.getGiftsSent).toHaveBeenCalledWith(ACTOR_ID);
  });
});
