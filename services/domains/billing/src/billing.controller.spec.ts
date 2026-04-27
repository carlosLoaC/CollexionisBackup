import { BadRequestException } from '@nestjs/common';
import { BillingController } from './billing.controller';

describe('BillingController', () => {
  const billingServiceMock: any = {
    getPlans: jest.fn(),
    getQuote: jest.fn(),
    estimateCommission: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SYSTEM_API_KEY = 'x'.repeat(32);
    process.env.SERVICE_TOKEN_INTERNAL = 'y'.repeat(32);
  });

  it('delegates plan and quote requests', () => {
    const controller = new BillingController(billingServiceMock);
    billingServiceMock.getPlans.mockReturnValue({ status: 'ok' });
    billingServiceMock.getQuote.mockReturnValue({ status: 'ok' });

    expect(controller.getPlans()).toEqual({ status: 'ok' });
    expect(controller.getQuote({ plan: 'starter' } as any)).toEqual({ status: 'ok' });
  });

  it('rejects internal commission request with invalid service credentials', () => {
    const controller = new BillingController(billingServiceMock);

    expect(() =>
      controller.estimateCommission('bad', '', '', {
        subtotalUsd: 12.4,
      } as any),
    ).toThrow(BadRequestException);
  });
});
