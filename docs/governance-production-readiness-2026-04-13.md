# Governance Production Readiness - 2026-04-13

## Scope
This checklist covers production readiness for governance service plus platform-level gates that can block a safe rollout.

## Evidence Executed Today

1. Domain quality gate (governance package)
- Command: `pnpm test && pnpm test:cov && pnpm build`
- Result: PASS
- Suites: 7/7
- Tests: 73/73
- Coverage (all governance files):
  - Statements: 87.10%
  - Branches: 60.86%
  - Functions: 89.11%
  - Lines: 89.51%
- governance.service.ts:
  - Statements: 86.05%
  - Branches: 57.49%
  - Lines: 88.77%

2. Production relaunch smoke focused on governance only (web checks skipped)
- Command: `node scripts/prod-relaunch-check.mjs --services=governance --print-env --skip-web`
- Result: PASS
- Governance probe: UP (200)

3. Production relaunch smoke with web checks included
- Command: `node scripts/prod-relaunch-check.mjs --services=governance --print-env`
- Result: FAIL (3 failed checks)
- Failures:
  - `https://www.collexionis.com/images/cofre_collexionis.jpg` -> 404
  - `https://www.collexionis.com/api/auth/individual/auth/context` -> 500
  - `https://www.collexionis.com/api/auth/individual/auth/me` -> 500

4. Lightweight load probe on governance health endpoint
- Method: Node `fetch` concurrent probe (120 requests, concurrency 12)
- Endpoint: `https://collexionis-governance-1tgl.onrender.com/health`
- Result:
  - requests: 120
  - non_2xx: 0
  - latency_avg: 0.2098s
  - latency_min: 0.1500s
  - latency_max: 0.6640s

5. Rollback metadata check
- File checked: `web/.deploy/last-prod.json`
- Result: missing
- Impact: `scripts/web-rollback-last.mjs` cannot execute until state exists.

## Go/No-Go Decision
Current state for full production confidence: NO-GO (platform gate).

Reason:
- Governance service itself is healthy and hardened.
- Global smoke has platform blockers in web BFF auth endpoints and missing rollback state metadata.

## Required Fixes Before Canary

1. Fix web BFF auth endpoint 500s
- Target endpoints:
  - `/api/auth/individual/auth/context`
  - `/api/auth/individual/auth/me`
- Owner: auth + web integration
- Done when:
  - Both endpoints return <500 under normal and unauthenticated scenarios.

2. Restore missing production image asset
- Target asset:
  - `/images/cofre_collexionis.jpg`
- Owner: web
- Done when:
  - Endpoint returns 200 in production.

3. Recreate rollback state metadata
- Required by script:
  - `scripts/web-rollback-last.mjs`
- Owner: web deploy flow
- Done when:
  - `web/.deploy/last-prod.json` exists with `previousProductionUrl` populated.

## Re-Validation Commands

Run after applying fixes:

1. Full relaunch check (strict)
- `node scripts/prod-relaunch-check.mjs --services=governance --print-env --strict`

2. Governance package gate
- `cd services/domains/governance && pnpm test && pnpm test:cov && pnpm build`

3. Optional quick load sanity
- Repeat Node fetch probe on governance `/health`.

## Canary Rollout Plan (After All Green)

1. Deploy governance via existing pipeline.
2. Monitor first 30 minutes:
- 5xx rate
- p95 latency
- auth context endpoint status
- governance health and metrics endpoint availability
3. Keep rollback command prepared:
- `pnpm --filter @collexionis/web run prod:rollback:last`
4. Expand traffic only if all gates remain stable.

## Final Note
Governance domain is production-ready by code quality and runtime probe. Platform release is blocked until web/auth smoke failures and rollback metadata are resolved.
