import { BillingService } from './billing.service';

describe('BillingService', () => {
  let service: BillingService;

  beforeEach(() => {
    service = new BillingService();
  });

  it('returns robust plans payload', () => {
    const result = service.getPlans();
    expect(result.status).toBe('ok');
    expect(result.plans.pro.monthlyPriceUsd).toBe(19);
  });

  it('recommends wallet bundles for low-ticket economies', () => {
    const result = service.getQuote({ plan: 'pro', avgTicketUsd: 1.2, estimatedTransactions: 2000 });
    expect(result.quote.recommendation.rail).toBe('wallet_bundle');
  });

  it('estimates commissions with plan-aware rates', () => {
    const result = service.estimateCommission({ subtotalUsd: 100, plan: 'enterprise', rail: 'direct_charge' });
    expect(result.estimate.platformFeeBps).toBe(650);
    expect(typeof result.estimate.netCommissionUsd).toBe('number');
  });
});
