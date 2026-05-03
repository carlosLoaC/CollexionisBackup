import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { billingApi } from '@collexionis/lib';
import type { BillingPlanInfo, BillingTokenBalance } from '@collexionis/lib';

/**
 * Provides token balance + plan info for ContextualHeader chips.
 * Single source for all tabs that want to show "saldo" or "Activar Advisor/Agent".
 */
export function useContextualTokens() {
	const { user } = useAuth();
	const actorId = user?.actorId || null;
	const [balance, setBalance] = useState<BillingTokenBalance | null>(null);
	const [plan, setPlan] = useState<BillingPlanInfo | null>(null);
	const [loading, setLoading] = useState(false);

	const refresh = useCallback(async () => {
		if (!actorId) return;
		setLoading(true);
		try {
			const [b, p] = await Promise.all([
				billingApi.getTokenBalance(actorId).catch(() => null),
				billingApi.getPlanInfo(actorId).catch(() => null),
			]);
			setBalance(b);
			setPlan(p);
		} finally {
			setLoading(false);
		}
	}, [actorId]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	return {
		balance: balance?.balance ?? 0,
		plan,
		advisorEnabled: plan?.config?.advisorEnabled ?? false,
		agentEnabled: plan?.config?.agentEnabled ?? false,
		loading,
		refresh,
	};
}
