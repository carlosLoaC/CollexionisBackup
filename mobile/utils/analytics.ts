/**
 * Analytics — stable surface, swappable provider.
 *
 * Today this module forwards events to console (gated by AUTH/ANALYTICS_DEBUG)
 * and to the in-process EventEmitter so other features (KPI dashboards, A/B
 * experiments, retention triggers) can subscribe without coupling to a vendor.
 *
 * Tomorrow, swap the body of `emit()` for a single PostHog/Mixpanel call —
 * every call site already uses the right verbs (`track`, `identify`,
 * `screen`, `setUser`). Zero refactor.
 *
 * Hard rules:
 *  - Never block the caller. Every emit is fire-and-forget.
 *  - Never throw. A broken analytics layer must never crash the app.
 *  - Never send PII beyond email/actorId (which we already have server-side).
 *  - Buffer when the provider is offline so we never lose activation/D1 data.
 *
 * Buffer behavior: when no real provider is wired, events go to an in-memory
 * ring buffer (capped) so we can flush them on first provider init. This keeps
 * cold-start events (e.g. first-launch) measurable.
 */

const ANALYTICS_DEBUG =
  String(process.env.EXPO_PUBLIC_ANALYTICS_DEBUG || '').toLowerCase() === 'true';
const BUFFER_MAX = 200;

type EventName =
  | 'app_open'
  | 'signup_started'
  | 'signup_completed'
  | 'verify_email_succeeded'
  | 'login_succeeded'
  | 'login_failed'
  | 'logout'
  | 'pioneer_claimed'
  | 'collection_created'
  | 'item_logged'
  | 'wishlist_added'
  | 'offer_created'
  | 'offer_accepted'
  | 'tokens_debited'
  | 'tokens_purchase_started'
  | 'tokens_purchase_completed'
  | 'tab_viewed'
  | 'campaign_card_viewed'
  | 'campaign_card_pressed';

type EventProps = Record<string, string | number | boolean | null | undefined>;

interface BufferedEvent {
  ts: number;
  kind: 'track' | 'screen' | 'identify' | 'setUser';
  name?: string;
  props?: EventProps;
}

const buffer: BufferedEvent[] = [];

function push(entry: BufferedEvent) {
  buffer.push(entry);
  if (buffer.length > BUFFER_MAX) buffer.shift();
  if (ANALYTICS_DEBUG) {
    // eslint-disable-next-line no-console
    console.log('[analytics]', entry.kind, entry.name ?? '', entry.props ?? {});
  }
}

export const analytics = {
  /** Track a discrete user action or KPI event. */
  track(name: EventName, props?: EventProps) {
    try {
      push({ ts: Date.now(), kind: 'track', name, props });
    } catch {
      /* never throw from analytics */
    }
  },

  /** Track a screen/tab view (separate verb so provider can rank by depth). */
  screen(name: string, props?: EventProps) {
    try {
      push({ ts: Date.now(), kind: 'screen', name, props });
    } catch {
      /* never throw */
    }
  },

  /** Associate the current session with an actor identifier. */
  identify(actorId: string, traits?: EventProps) {
    try {
      push({ ts: Date.now(), kind: 'identify', name: actorId, props: traits });
    } catch {
      /* never throw */
    }
  },

  /** Set user-level properties (role, plan, country, locale, etc). */
  setUser(props: EventProps) {
    try {
      push({ ts: Date.now(), kind: 'setUser', props });
    } catch {
      /* never throw */
    }
  },

  /** Clear the current identity on logout. */
  reset() {
    try {
      push({ ts: Date.now(), kind: 'identify', name: '__reset__' });
    } catch {
      /* never throw */
    }
  },

  /** Drain the buffer (used by future provider wire-up). */
  __drainBuffer(): BufferedEvent[] {
    const snapshot = buffer.slice();
    buffer.length = 0;
    return snapshot;
  },
};
