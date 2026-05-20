import AsyncStorage from '@react-native-async-storage/async-storage';
import { authApi } from '@collexionis/lib';

import { analytics } from './analytics';

/**
 * Pioneer auto-claim.
 *
 * The first Google Play closed-testing cohort is exactly the population we
 * need to identify as "pioneers" for retention/cohort analysis and the
 * World-Cup 2026 momentum window. Asking them to fill another form is
 * friction — we already have their verified email at signup. So at the
 * first successful signin/signup we silently POST it to the existing
 * `pioneer-lead` endpoint and record a local idempotency flag so we never
 * retry once a claim is server-recorded.
 *
 * Hard rules:
 *  - Fire-and-forget. Never block sign-in UX on a pioneer call.
 *  - Idempotent. Local flag + server `email @unique` constraint make
 *    re-calls a no-op.
 *  - Never throws. Captures any error and emits an analytics event so
 *    we can see the failure rate without breaking auth.
 */

const PIONEER_CLAIMED_KEY_PREFIX = '@pioneer_claimed:';

export interface PioneerClaimArgs {
  email: string;
  locale?: string;
  source?: string;
}

export async function tryClaimPioneer(args: PioneerClaimArgs): Promise<void> {
  const email = (args.email || '').trim().toLowerCase();
  if (!email) return;
  const flagKey = `${PIONEER_CLAIMED_KEY_PREFIX}${email}`;
  try {
    const already = await AsyncStorage.getItem(flagKey);
    if (already === '1') return;

    void (async () => {
      try {
        await authApi.capturePioneerLead({
          email,
          source: args.source ?? 'mobile-play-cohort',
          locale: args.locale,
        });
        await AsyncStorage.setItem(flagKey, '1');
        analytics.track('pioneer_claimed', { source: args.source ?? 'mobile-play-cohort', locale: args.locale ?? null });
      } catch (error) {
        // Server may transiently fail (cold start). Do NOT set the local flag
        // so the next launch retries automatically. Surface to analytics so
        // we can monitor success rate without touching the auth UX.
        analytics.track('pioneer_claimed', {
          source: args.source ?? 'mobile-play-cohort',
          locale: args.locale ?? null,
          error: String((error as Error)?.message ?? error),
        });
      }
    })();
  } catch {
    /* AsyncStorage failure should never break auth */
  }
}
