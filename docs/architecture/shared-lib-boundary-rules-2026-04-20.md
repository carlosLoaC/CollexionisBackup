# Shared Lib Boundary Rules (2026-04-20)

Goal: keep `@collexionis/lib` coherent as the monorepo grows.

## 1) Layer intent (single responsibility)

- `contracts/`
- Purpose: transport contract at service boundaries.
- Contains: TypeScript interfaces/types + Zod schemas + boundary parsers.
- Rule: if data crosses process/network boundary, define it here first.

- `api/`
- Purpose: service client wrappers.
- Contains: request/response orchestration, schema validation, normalization to consumer shape.
- Rule: no UI-specific presentational formatting here (colors, labels, visual text).

- `models/`
- Purpose: frontend display/view models.
- Contains: derived fields and stable shapes for UI state/hooks/components.
- Rule: create only when there is a real projection from transport contract to UI model.

- `web/src/lib/*` and `mobile/*/shared/*`
- Purpose: runtime-coupled frontend helpers.
- Contains: browser/session/cookie storage helpers (web), device/runtime helpers (mobile).
- Rule: host-runtime logic never belongs in global lib.

- `nestjs/`
- Purpose: reusable backend runtime primitives shared by multiple services.
- Contains: middlewares/interceptors/observability/sentry/notification dispatch helpers.
- Rule: only add logic that is framework-level and cross-service.

- `utils/`
- Purpose: pure cross-runtime helpers used by >=2 bounded contexts.
- Rule: utility code must have measurable reuse and explicit owner.

## 2) When to extract to models/

Extract to `models/` only if ALL are true:

1. At least one consumer needs a shape different from transport (`contracts`).
2. The mapping is deterministic and reusable (same projection used in >=2 screens/hooks/modules).
3. The model includes computed/derived fields that should not live in backend contract.
4. Keeping raw contract in UI would increase coupling to backend naming/payload drift.

Do NOT extract if any applies:

- It is just a rename with no reuse.
- Only one screen uses the transformed shape.
- The shape is still a raw API wire object.

## 3) Why models are not required for all 15 services

`models/` is not a one-folder-per-service requirement.

- Required where UI projection is heavy and repeated (currently inventory/trading).
- Not required where transport contract is consumed almost directly.

Creating empty or near-empty model files for all services is architectural noise.

## 4) Browser runtime policy

Browser runtime helpers must live in web shared layer, not in lib.

Current value observed:

- Token/session helpers and active actor extraction are reused by web inspectors and dashboard flows.
- Session change emitter is a cross-feature mechanism for login/logout/switch-user consistency.

Rule:

- Browser code must be isolated from node-only dependencies.
- Keep browser runtime ownership in web so lib remains host-agnostic and globally reusable.

## 5) Nestjs folder policy vs per-service middleware copies

`lib/nestjs` should host only middleware/interceptors that are shared and policy-level.

Promotion rule to move middleware from service-local to `lib/nestjs`:

1. Same behavior needed in >=3 services.
2. No service-specific DB/query/business dependency.
3. Configurable by options/env without forking code.
4. Has at least one shared unit test at lib level.

Keep service-local middleware when:

- It depends on service domain internals.
- It differs intentionally by service policy.

Current observation:

- `ExtractUserIdMiddleware`, observability, and sentry helpers are valid in `lib/nestjs`.
- Several service-local middleware files are duplicated variants; these are migration candidates into configurable shared middleware packages.

## 6) Utils value gate (to avoid utility dump)

Each new util must pass a value gate:

1. Reuse: used by >=2 bounded contexts (web/mobile/services) OR >=3 call sites in one context.
2. Stability: expected to be stable for >=2 release cycles.
3. Ownership: has a clear domain owner.
4. Testability: deterministic behavior and unit-testable.
5. Non-triviality: more than one-liner convenience wrapper.

If gate fails:

- Keep it local to feature/service.
- Do not export from `lib/src/utils/index.ts`.

## 7) Immediate governance actions

1. Keep `models/` as-is (inventory/trading only).
2. Keep browser runtime in web shared boundary, not in lib.
3. Keep `nestjs/` but start dedupe plan for repeated local middleware into configurable shared variants.
4. Audit `utils/` exports quarterly:
- remove dead exports,
- move single-use helpers back to local feature folders,
- keep only reused, policy-level, or boundary-critical helpers.

## 8) PR checklist (required)

Any PR adding to `lib` must answer:

1. Which layer is this (`contracts/api/models/nestjs/utils/web-shared/mobile-shared`) and why?
2. What existing layer was considered and rejected?
3. Is this cross-boundary/cross-service/cross-frontend enough to justify shared placement?
4. What are the expected consumers?
5. What is the rollback path if this shared abstraction is wrong?
