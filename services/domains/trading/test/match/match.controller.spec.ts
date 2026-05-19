import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { MatchController } from '../../src/match/match.controller';

const ACTOR_ID = 'a8ef8692-4ca6-4414-9199-c52f0ecbc734';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('MatchController', () => {
  const serviceMock: any = {
    getTrading: jest.fn(),
    getRecommendations: jest.fn(),
    getTradingStats: jest.fn(),
  };

  const req = {
    headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('requires authorization and actor header for trading endpoint', async () => {
    const controller = new MatchController(serviceMock);

    await expect(controller.getTrading({ headers: {} } as any)).rejects.toThrow(UnauthorizedException);
    await expect(controller.getTrading({ headers: { authorization: 'Bearer t' } } as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('parses status and pagination in getTrading', async () => {
    const controller = new MatchController(serviceMock);
    serviceMock.getTrading.mockResolvedValueOnce({ items: [{ id: 'x' }], total: 1 });

    const result = await controller.getTrading(req, ['ForSale', 'ForTrade'], '20', '5');

    expect(serviceMock.getTrading).toHaveBeenCalledWith(ACTOR_ID, {
      status: ['ForSale', 'ForTrade'],
      limit: 20,
      offset: 5,
    });
    expect(result).toEqual({ Items: [{ id: 'x' }], Total: 1 });
  });

  it('delegates recommendations and stats', async () => {
    const controller = new MatchController(serviceMock);
    serviceMock.getRecommendations.mockResolvedValueOnce({
      items: [{ id: 'r1' }],
      total: 1,
      stats: {
        totalItems: 1,
        needsItemCount: 0,
        mutualMatchCount: 1,
        perfectMatchCount: 0,
        forSaleCount: 1,
        forTradeCount: 0,
        forAuctionCount: 0,
      },
    });
    serviceMock.getTradingStats.mockResolvedValueOnce({ forSale: 1, forTrade: 2, forAuction: 3 });

    const rec = await controller.getRecommendations(req, '10', '0', 'true');
    const stats = await controller.getTradingStats();

    expect(serviceMock.getRecommendations).toHaveBeenCalledWith(ACTOR_ID, {
      limit: 10,
      offset: 0,
      onlyMatches: true,
    });
    expect(rec).toEqual(expect.objectContaining({ Total: 1 }));
    expect(stats).toEqual({ forSale: 1, forTrade: 2, forAuction: 3 });
  });

  it('rejects invalid status and pagination values', async () => {
    const controller = new MatchController(serviceMock);

    await expect(controller.getTrading(req, ['ForSale', 'INVALID'] as any, '20', '5')).rejects.toThrow(
      BadRequestException,
    );
    await expect(controller.getTrading(req, ['ForSale'], '0', '5')).rejects.toThrow(BadRequestException);
    await expect(controller.getRecommendations(req, '-1', '0', 'false')).rejects.toThrow(BadRequestException);
  });
});
