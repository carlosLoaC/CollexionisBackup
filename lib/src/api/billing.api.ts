import { getApiBase, httpClient } from './client';
import type {
  BillingChargeTokensRequest,
  BillingChargeTokensResponse,
  BillingCreateCheckoutRequest,
  BillingCheckoutSession,
  BillingCurrentSubscription,
  BillingPlanInfo,
  BillingPortalRequest,
  BillingProvisionActorResponse,
  BillingTokenBalance,
  BillingTokenTransaction,
  SubscriptionPlan,
} from '../contracts/billing.contract';

const base = () => getApiBase('billing');

/**
 * API Cliente para Billing Service — suscripciones, tokens, portal Stripe
 */
export const billingApi = {
  // Plan Maestro 2026 §3.4: plan apenas cambia entre logins → cache 5 min.
  getPlanInfo: (actorId: string): Promise<BillingPlanInfo> =>
    httpClient.get<BillingPlanInfo>(`${base()}/billing/subscription/plan/${actorId}`, undefined, { cacheTtlMs: 5 * 60_000 }),

  getCurrentSubscription: (actorId: string): Promise<BillingCurrentSubscription> =>
    httpClient.get<BillingCurrentSubscription>(`${base()}/billing/subscription/current/${actorId}`),

  createCheckout: (
    plan: SubscriptionPlan,
    interval: 'month' | 'year',
    successUrl: string,
    cancelUrl: string,
  ): Promise<BillingCheckoutSession> =>
    httpClient.post<BillingCheckoutSession>(`${base()}/billing/subscription/checkout`, {
      plan,
      interval,
      successUrl,
      cancelUrl,
    } satisfies BillingCreateCheckoutRequest),

  createBillingPortal: (returnUrl: string): Promise<{ url: string }> =>
    httpClient.post<{ url: string }>(`${base()}/billing/subscription/portal`, { returnUrl } satisfies BillingPortalRequest),

  // Plan Maestro 2026 §3.4: balance se actualiza en mutaciones de tokens;
  // entre tanto cache 60 s. chargeTokens() invalida abajo.
  getTokenBalance: (actorId: string): Promise<BillingTokenBalance> =>
    httpClient.get<BillingTokenBalance>(`${base()}/billing/tokens/balance/${actorId}`, undefined, { cacheTtlMs: 60_000 }),

  getTokenHistory: (actorId: string): Promise<BillingTokenTransaction[]> =>
    httpClient.get<BillingTokenTransaction[]>(`${base()}/billing/tokens/history/${actorId}`),

  chargeTokens: (
    kind: string,
    referenceId?: string,
    description?: string,
  ): Promise<BillingChargeTokensResponse> =>
    httpClient.post<BillingChargeTokensResponse>(
      `${base()}/billing/tokens/charge`,
      { kind, referenceId, description } satisfies BillingChargeTokensRequest,
      undefined,
      { invalidate: ['/billing/tokens/balance', '/billing/tokens/history'] },
    ),

  provisionNewActor: (actorId: string, profileId: string): Promise<BillingProvisionActorResponse> =>
    httpClient.post<BillingProvisionActorResponse>(
      `${base()}/billing/subscription/provision/${actorId}/${profileId}`,
      {},
    ),
};
