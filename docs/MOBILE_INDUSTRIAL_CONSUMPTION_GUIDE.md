# Mobile Industrial Consumption Guide (binding policy)

> **Last updated:** 2026-05-19
> **Status:** ENFORCEABLE — every PR touching mobile must pass this checklist.
> **Why this exists:** On 2026-05-19 Render suspended all 15 services because
> anti-sleep traffic + chatty mobile patterns ("consumo hormiga") burned the
> entire 750h/month free-tier budget. Until Collexionis can pay for Render
> paid plans, mobile must be engineered to consume as close to zero backend
> calls as physically possible while still feeling instant to the user.

This document defines the **industrial minimum-consumption baseline** for the
Collexionis mobile app. Any engineer reading this must be able to say:
*"It is impossible to minimize further without breaking the user experience."*

---

## 1. Non-negotiables (the law)

1. **No proactive wake traffic.** No `/health` pings, no warmup helpers,
   no keep-alive cron, no "let me prefetch in case the user navigates there".
   The first request must be a real user action.
2. **No periodic polling against backend** unless the screen is foregrounded
   AND the data is genuinely real-time critical (votations, transfer QR).
3. **No `refetchOnMount` / `refetchOnWindowFocus`.** React Query is configured
   with these disabled globally — do not re-enable them per-hook.
4. **No request the user did not explicitly ask for.** If the user did not
   pull-to-refresh, click, or scroll, you do not call the backend.
5. **Idempotent mutations only.** Every POST/PUT/PATCH from mobile must be
   safe to retry without producing duplicates. Use natural keys + outbox.
6. **Persisted cache is sacred.** AsyncStorage cache survives across launches;
   never call `queryClient.clear()` except on logout.

---

## 2. React Query configuration (already enforced)

File: [mobile/contexts/ReactQueryProvider.tsx](mobile/contexts/ReactQueryProvider.tsx)

```ts
{
  staleTime: 15 * 60_000,        // 15 min — tab switch within window = 0 calls
  gcTime: 24 * 60 * 60_000,      // 24 h — cache resident across suspensions
  refetchOnMount: false,         // never auto-refetch on remount
  refetchOnReconnect: 'always',  // ok: one shot after network resume
  refetchOnWindowFocus: false,   // never refetch when app returns to foreground
  networkMode: 'offlineFirst',   // serve cache, defer call until online
  retry: 2,                      // bounded — withColdStartRetry handles deep retries
  persister: AsyncStorage,       // 7-day persisted cache
}
```

**Do not weaken these defaults per-hook.** If a screen needs fresher data,
use a manual pull-to-refresh that calls `queryClient.invalidateQueries(...)`.

---

## 3. Mutation outbox (the right way to write to backend)

File: [mobile/utils/mutation-outbox.ts](mobile/utils/mutation-outbox.ts)

Every write goes through the outbox. The outbox:

- Persists pending mutations to AsyncStorage (survives app kill).
- Drains only when network is online (NetInfo) AND app is foregrounded.
- Periodic safety-net timer **only fires when `memoryQueue.length > 0`**.
- Optimistic UI update via React Query mutations → instant feedback, zero perceived latency.
- Idempotency key on every entry → server-side dedupe on retry.

**Rule:** if you write a `useMutation` that does not go through the outbox,
you are introducing a process-loss risk. Wrap every mutation handler with
`registerMutationHandler(kind, handler)` and enqueue from the UI.

---

## 4. Polling — when allowed and at what rate

| Screen / context        | Interval | Gated by                    | Justified? |
|-------------------------|----------|-----------------------------|------------|
| NotificationsContext    | 120 s    | `AppState === 'active'`     | YES — UX requires unread badge accuracy |
| Votations tab           | 60 s     | `useFocusEffect` (focused)  | YES — voting deadlines |
| TransferFlowSheet QR    | 5 s      | Sheet open + active transfer| YES — short-lived (<60 s) handshake |
| QRGenerator             | 5 s      | Modal open + active code    | YES — short-lived (<2 min) |
| LocationSync heartbeat  | 10 min   | Live mode active            | YES — primary signal is the OS watcher |
| MutationOutbox drain    | 30 s     | `queue.length > 0`          | YES — fires zero requests when idle |

**Anything else that polls = bug.** If you need to add a new poller:
1. State the user-facing reason in a PR comment.
2. Gate it by `useFocusEffect` + `AppState === 'active'`.
3. Set interval ≥ 60 s for non-realtime data.
4. Add a row to the table above.

---

## 5. Fetch frequency reduction tactics (apply ALL of these)

### 5.1 Dedupe identical requests
React Query already dedupes in-flight queries by key. **Use stable query keys**
(arrays of primitives), and never put `Date.now()` or random in the key.

### 5.2 Batch reads at screen-load time
A screen should fire **at most one network round-trip on first paint**.
If you need 4 pieces of data, expose a single BFF endpoint that returns them
together (e.g. `/api/inventory/initial-bundle`).

### 5.3 Paginate, don't prefetch-all
Use `useInfiniteQuery` with `pageSize ≥ 20`. Do not preload pages 2..N.

### 5.4 Image-first thinking
Use the local image cache. Images served from Supabase Storage are CDN-cached
and do **not** count against Render free-tier hours, but a `GET /api/items/{id}/image`
roundtrip through the BFF does. Always render `imageUrl` directly from the
catalog payload — never re-fetch it.

### 5.5 Local-first reference data
- Country list, dial codes, currencies, item categories, rarity labels:
  bundled in the app, never fetched.
- i18n translations: bundled.
- Anything that changes <1× per week: bundled, with a manual "refresh" action.

### 5.6 BigInt + numeric IDs
Mobile uses string IDs end-to-end. We never re-query because of ID drift.

---

## 6. What mobile must NOT do

- ❌ Call `/api/system-health` to check service status (was the worst offender, deleted).
- ❌ Call `/health` directly on any service base URL.
- ❌ Re-fetch on every screen remount.
- ❌ Poll generic endpoints on a timer (only the table in §4 is allowed).
- ❌ Send analytics pings synchronously per-event (batch via outbox).
- ❌ Verify auth token periodically against backend — use local expiry check + refresh-on-401.
- ❌ Call backend to localize/translate. Strings live in `mobile/locales/*`.

---

## 7. Inter-service resilience (server side — mobile relies on this)

Backend services tolerate sleep so mobile retries are minimal. From mobile,
**a single failed request is final** unless React Query's bounded retry triggers
(max 2 attempts). The actual cold-start absorption happens inside services
via [`withColdStartRetry`](lib/src/utils/cold-start-resilience.ts#L105) and the
[`resilientPost`](services/domains/wiki/src/utils/resilient-fetch.ts) wrapper.

This means mobile does **not** need to compensate for cold starts itself.
A single 90-second timeout per request from mobile is enough — the server
will internally retry the inter-service chain.

---

## 8. PR checklist (paste into every mobile PR)

- [ ] No new `setInterval` against a backend endpoint (or row added to §4 table).
- [ ] No new `fetch` / `apiClient.get` outside `useQuery` / `useMutation`.
- [ ] All new `useQuery` calls use stable, primitive query keys.
- [ ] All new `useMutation` calls go through `mutation-outbox`.
- [ ] No `refetchOnMount` / `refetchOnWindowFocus` overrides.
- [ ] No `staleTime: 0` overrides.
- [ ] No new `EXPO_PUBLIC_ENABLE_*_WARMUP` env flags.
- [ ] Reference data (countries, currencies, etc.) bundled, not fetched.
- [ ] If polling: gated by `useFocusEffect` AND `AppState === 'active'`.

---

## 9. Verification script (run before each release)

```bash
# Fails if anyone reintroduces anti-sleep patterns.
grep -rEn 'warmup|wake-?ping|/health|setInterval.*(fetch|api)|refetchOnWindowFocus.*true|refetchOnMount.*true' mobile/ \
  --include='*.ts' --include='*.tsx' \
  | grep -v 'service-health\.ts'   # service-health.ts is a tester-only diag tool
```

Acceptable matches:
- `mobile/utils/service-health.ts` (manual diagnostics tab, not used in core flows).
- `mobile/contexts/NotificationsContext.tsx`, `Votations.tsx`, `TransferFlowSheet.tsx`,
  `QRGenerator.tsx` (whitelisted in §4).

Any other match = block the release.

---

## 10. The bar

After this guide is applied, an idle Collexionis user (app open, doing nothing)
must produce **zero** requests per minute against Render-hosted services.
A user actively browsing must produce **≤ 1** request per screen navigation
when within the cache window.

If a measurement shows otherwise, treat it as a bug.
