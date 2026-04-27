import { useAuth } from '@/contexts/AuthContext';
import { billingApi } from '@/utils/api-wrapper';
import { useEffect, useState } from 'react';

/**
 * Lightweight global billing-status hook used by the app header to render
 * plan + token count side-by-side with the notifications button.
 *
 * - Silent failure: a missing billing service must never break the header.
 *   The hook falls back to `FREE` plan / 0 tokens when the endpoint is
 *   unavailable.
 * - One call per actorId change. Consumers can call `refresh()` after a
 *   topup or subscription change.
 */
export function useBillingStatus() {
  const { actorId } = useAuth();
  const [plan, setPlan] = useState<string>('FREE');
  const [tokens, setTokens] = useState<number>(0);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!actorId) {
      setPlan('FREE');
      setTokens(0);
      return;
    }
    let cancelled = false;
    Promise.allSettled([
      billingApi.getPlanInfo(actorId),
      billingApi.getTokenBalance(actorId),
    ]).then(([planRes, tokensRes]) => {
      if (cancelled) return;
      if (planRes.status === 'fulfilled') {
        setPlan(planRes.value?.subscriptionPlan ?? 'FREE');
      }
      if (tokensRes.status === 'fulfilled') {
        setTokens(Number(tokensRes.value?.balance ?? 0));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [actorId, version]);

  const refresh = () => setVersion((v) => v + 1);

  return { plan, tokens, refresh };
}
