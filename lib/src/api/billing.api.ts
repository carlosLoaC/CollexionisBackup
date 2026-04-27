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
  getPlanInfo: (actorId: string): Promise<BillingPlanInfo> =>
    httpClient.get<BillingPlanInfo>(`${base()}/api/subscription/plan/${actorId}`),

  getCurrentSubscription: (actorId: string): Promise<BillingCurrentSubscription> =>
    httpClient.get<BillingCurrentSubscription>(`${base()}/api/subscription/current/${actorId}`),

  createCheckout: (
    plan: SubscriptionPlan,
    interval: 'month' | 'year',
    successUrl: string,
    cancelUrl: string,
  ): Promise<BillingCheckoutSession> =>
    httpClient.post<BillingCheckoutSession>(`${base()}/api/subscription/checkout`, {
      plan,
      interval,
      successUrl,
      cancelUrl,
    } satisfies BillingCreateCheckoutRequest),

  createBillingPortal: (returnUrl: string): Promise<{ url: string }> =>
    httpClient.post<{ url: string }>(`${base()}/api/subscription/portal`, { returnUrl } satisfies BillingPortalRequest),

  getTokenBalance: (actorId: string): Promise<BillingTokenBalance> =>
    httpClient.get<BillingTokenBalance>(`${base()}/api/tokens/balance/${actorId}`),

  getTokenHistory: (actorId: string): Promise<BillingTokenTransaction[]> =>
    httpClient.get<BillingTokenTransaction[]>(`${base()}/api/tokens/history/${actorId}`),

  chargeTokens: (
    kind: string,
    referenceId?: string,
    description?: string,
  ): Promise<BillingChargeTokensResponse> =>
    httpClient.post<BillingChargeTokensResponse>(`${base()}/api/tokens/charge`, {
      kind,
      referenceId,
      description,
    } satisfies BillingChargeTokensRequest),

  provisionNewActor: (actorId: string, profileId: string): Promise<BillingProvisionActorResponse> =>
    httpClient.post<BillingProvisionActorResponse>(
      `${base()}/api/subscription/provision/${actorId}/${profileId}`,
      {},
    ),
};
