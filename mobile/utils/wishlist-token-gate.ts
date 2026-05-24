/**
 * Wishlist token gating helpers.
 *
 * Plan Maestro 2026 §3.6 — Monetization rails:
 *  - Advisor: passive watcher, FLOOR cost = ADVISOR_TOKEN_COST per activation.
 *  - Agent: active automator, FLOOR cost = AGENT_TOKEN_COST per activation.
 *
 * These floors mirror policy v1.0.0. The real per-item charge is computed
 * server-side by computeTokenCost() and persisted in EconomyTokenLedger.
 *
 * Trading service now performs atomic toggle + charge/refund, persisting the
 * consumption ledger ids on each Wishlist entry.
 */
import { Alert } from 'react-native';
import { billingApi } from '@collexionis/lib';
import type { BillingTokenBalance } from '@collexionis/lib';

export const ADVISOR_TOKEN_COST = 5;
export const AGENT_TOKEN_COST = 15;

export type WishlistTokenAction = 'advisor' | 'agent';

export function getActionCost(action: WishlistTokenAction): number {
  return action === 'agent' ? AGENT_TOKEN_COST : ADVISOR_TOKEN_COST;
}

/**
 * Validates that the user holds enough tokens to activate `action`.
 * Returns `false` and surfaces an Alert when funds are insufficient.
 *
 * @param userId       actor id
 * @param action       'advisor' | 'agent'
 * @param i18n         translator (`t`) so the helper can build a message with
 *                     the real balance and cost without callers pre-rendering.
 */
export async function ensureTokensForActivation(
  userId: string,
  action: WishlistTokenAction,
  i18n: (
    key: string,
    options?: Record<string, string | number>,
  ) => string,
): Promise<{ ok: boolean; balance: number; cost: number }> {
  const cost = getActionCost(action);
  let balance = 0;
  try {
    const result: BillingTokenBalance = await billingApi.getTokenBalance(userId);
    balance = Number(result?.balance ?? 0);
  } catch {
    // Network failure: be conservative, treat as zero so we never debit blindly.
    balance = 0;
  }
  if (balance >= cost) {
    return { ok: true, balance, cost };
  }
  const kindLabel = i18n(
    action === 'agent' ? 'wishlistCommerce.actionAgent' : 'wishlistCommerce.actionAdvisor',
  );
  const title = i18n('wishlistCommerce.insufficientTokensTitle');
  const body = i18n('wishlistCommerce.insufficientTokensBody', {
    cost,
    balance,
    kind: kindLabel,
  });
  const cta = i18n('wishlistCommerce.insufficientTokensCta');
  Alert.alert(title, `${body}\n\n${cta}`);
  return { ok: false, balance, cost };
}

