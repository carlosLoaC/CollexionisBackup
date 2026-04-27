export type SubscriptionPlan = 'FREE' | 'PLUS' | 'PRO';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'UNPAID' | 'INCOMPLETE';

export interface BillingPlanInfo {
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus | null;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  stripeCustomerId: string | null;
  wishlistSlotsLimit: number | null;
  wishlistSlotsUsed: number;
  isInTrial: boolean;
  config: {
    wishlistSlotsLimit: number | null;
    monthlyTokenGrant: number;
    advisorEnabled: boolean;
    agentEnabled: boolean;
    amountMonthlyUSD: number;
  };
}

export interface BillingTokenBalance {
  actorId: string;
  balance: number;
}

// Backward-compatible aliases used by existing mobile/web consumers.
export type PlanInfo = BillingPlanInfo;
export type TokenBalance = BillingTokenBalance;

export interface BillingTokenTransaction {
  id: string;
  actorId: string;
  kind: string;
  delta: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
}

export interface BillingCheckoutSession {
  url: string;
}

export interface BillingCurrentSubscription {
  actorId: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
}

export interface BillingCreateCheckoutRequest {
  plan: SubscriptionPlan;
  interval: 'month' | 'year';
  successUrl: string;
  cancelUrl: string;
}

export interface BillingPortalRequest {
  returnUrl: string;
}

export interface BillingChargeTokensRequest {
  kind: string;
  referenceId?: string;
  description?: string;
}

export interface BillingChargeTokensResponse {
  balanceAfter: number;
}

export interface BillingProvisionActorResponse {
  actorId: string;
  profileId: string;
  success: boolean;
}
