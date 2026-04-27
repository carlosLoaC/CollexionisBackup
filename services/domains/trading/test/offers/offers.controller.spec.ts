import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { OffersController } from '../../src/offers/offers.controller';

const ACTOR_ID = 'ab1fc39b-46fd-4616-860f-7f95fcd4705a';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('OffersController', () => {
  const serviceMock: any = {
    getMyOffers: jest.fn(),
    getOffersReceived: jest.fn(),
    getOfferById: jest.fn(),
    createOffer: jest.fn(),
    respondToOffer: jest.fn(),
    cancelOffer: jest.fn(),
    getOfferStats: jest.fn(),
  };

  const req = { headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('requires actor header', async () => {
    const controller = new OffersController(serviceMock);
    await expect(controller.getMyOffers({ headers: {} } as any)).rejects.toThrow(UnauthorizedException);
    await expect(controller.getMyOffers({ headers: { 'x-actor-id': ACTOR_ID } } as any)).rejects.toThrow(UnauthorizedException);
  });

  it('delegates read endpoints', async () => {
    const controller = new OffersController(serviceMock);
    serviceMock.getMyOffers.mockResolvedValueOnce([{ id: 'o1' }]);
    serviceMock.getOffersReceived.mockResolvedValueOnce([{ id: 'o2' }]);
    serviceMock.getOfferById.mockResolvedValueOnce({ id: 'o1' });
    serviceMock.getOfferStats.mockResolvedValueOnce({ sent: 1, received: 1 });

    await expect(controller.getMyOffers(req, 'PENDING')).resolves.toEqual({ data: [{ id: 'o1' }] });
    await expect(controller.getReceivedOffers(req, 'PENDING')).resolves.toEqual({ data: [{ id: 'o2' }] });
    await expect(controller.getById('o1', req)).resolves.toEqual({ id: 'o1' });
    await expect(controller.getStats(req)).resolves.toEqual({ sent: 1, received: 1 });
  });

  it('throws not found when offer does not exist', async () => {
    const controller = new OffersController(serviceMock);
    serviceMock.getOfferById.mockResolvedValueOnce(null);

    await expect(controller.getById('missing', req)).rejects.toThrow(NotFoundException);
  });

  it('delegates create/respond/cancel and validates respond payload', async () => {
    const controller = new OffersController(serviceMock);
    serviceMock.createOffer.mockResolvedValueOnce({ id: 'o3' });
    serviceMock.respondToOffer.mockResolvedValueOnce({ id: 'o3', status: 'ACCEPTED' });
    serviceMock.cancelOffer.mockResolvedValueOnce({ id: 'o3', status: 'CANCELLED' });

    await expect(controller.create(req, { targetType: 'item', targetId: '1' } as any)).resolves.toEqual({ id: 'o3' });
    expect(serviceMock.createOffer).toHaveBeenCalledWith(expect.objectContaining({ fromUserId: ACTOR_ID }));

    await expect(controller.respond('o3', req, { status: 'ACCEPTED' } as any)).resolves.toEqual(
      expect.objectContaining({ status: 'ACCEPTED' }),
    );

    await expect(controller.respond('', req, { status: 'ACCEPTED' } as any)).rejects.toThrow(BadRequestException);
    await expect(controller.respond('o3', req, { status: 'PENDING' } as any)).rejects.toThrow(BadRequestException);
    await expect(controller.respond('o3', req, {} as any)).rejects.toThrow(BadRequestException);

    await expect(controller.cancel(req, 'o3')).resolves.toEqual(expect.objectContaining({ status: 'CANCELLED' }));
  });
});
