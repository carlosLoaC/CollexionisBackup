import { UnauthorizedException } from '@nestjs/common';
import { OffersController } from '../src/offers/offers.controller';
import { OffersService } from '../src/offers/offers.service';
import { TransactionsController } from '../src/transactions/transactions.controller';
import { TransactionsService } from '../src/transactions/transactions.service';
import { WishlistController } from '../src/wishlist/wishlist.controller';
import { WishlistService } from '../src/wishlist/wishlist.service';

const ACTOR_ID = '50f6fa17-52e9-419b-bc70-d95a05db1f4a';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('Trading access control', () => {
  const originalSystemApiKey = process.env.SYSTEM_API_KEY;

  afterEach(() => {
    if (originalSystemApiKey === undefined) {
      delete process.env.SYSTEM_API_KEY;
    } else {
      process.env.SYSTEM_API_KEY = originalSystemApiKey;
    }
  });

  it('requires a valid system key on admin transactions endpoints', async () => {
    process.env.SYSTEM_API_KEY = 'system-key';

    const transactionsService = {
      getAllTransactions: jest.fn(),
      getAllDisputes: jest.fn(),
      resolveDisputeAsSystem: jest.fn(),
    } as unknown as TransactionsService;
    const controller = new TransactionsController(transactionsService);

    await expect(controller.getAllTransactions(undefined, undefined)).rejects.toThrow(UnauthorizedException);
    await expect(controller.getAllDisputes('wrong-key', undefined)).rejects.toThrow('Invalid system key');

    await controller.getAllTransactions('system-key', 'PENDING_CONFIRMATION');
    expect(transactionsService.getAllTransactions).toHaveBeenCalledWith('PENDING_CONFIRMATION');
  });

  it('fails closed when wishlist internal activation has no configured system key', async () => {
    delete process.env.SYSTEM_API_KEY;

    const wishlistService = {
      processMarketActivation: jest.fn(),
    } as unknown as WishlistService;
    const controller = new WishlistController(wishlistService);

    await expect(
      controller.processMarketActivation('any-key', {
        assetType: 'USER_ITEM',
        assetRecordId: 'asset-1',
        ownerActorId: 'actor-1',
        marketStatus: 'ForSale',
        targetType: 'item',
        targetId: 'target-1',
      }),
    ).rejects.toThrow('SYSTEM_API_KEY not configured');
  });

  it('requires participant access to read an offer', async () => {
    const offersService = {
      getOfferById: jest.fn().mockResolvedValue({ Id: 'offer-1' }),
    } as unknown as OffersService;
    const controller = new OffersController(offersService);

    const request = {
      headers: { authorization: makeBearerJwt({ activeActorId: ACTOR_ID }), 'x-actor-id': ACTOR_ID },
    } as any;

    await controller.getById('offer-1', request);
    expect(offersService.getOfferById).toHaveBeenCalledWith('offer-1', ACTOR_ID);
  });
});
