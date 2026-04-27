# Engineering Extreme Mode (EEM)

Purpose: define a strict, repeatable operating model to build a world-class platform with contract reliability, security, performance, and high delivery velocity.

Alias in team conversations: "modo ingenieria extrema".

## 1. Activation

EEM is active when any of these is true:

- Product owner requests high-rigor execution.
- Work touches auth, payments, identity, or cross-service contracts.
- Work introduces or changes public API payloads.
- Work has production-impacting reliability risk.

When active, EEM rules are mandatory and non-optional.

## 2. Core Principles

- Contract-first over implementation-first.
- One source of truth for public API shapes.
- Runtime validation at service boundaries.
- Backward compatibility by default.
- Security by design, not as a post-step.
- Observability and operational readiness included in done criteria.

## 2.1 Documentation Rigor Mode (Mandatory)

- Every production-impacting fix must leave an auditable trace in docs: decision, contract delta, affected modules, rollback notes, and validation evidence.
- No ambiguous language in technical docs: use explicit terms, exact fields, and explicit responsibilities.
- If a contract changes, documentation must include:
   - canonical schema before/after,
   - impacted consumers (service/lib/mobile/web),
   - migration status.
- Work is not done if code changed but the operational documentation for that change is missing.
- Documentation must match executable reality: examples, payloads, and runbooks are treated as production artifacts.

## 3. Architecture Rules (Mandatory)

- Domain code lives only under services/domains/*.
- Backend shared code that is cross-domain but not global-ecosystem level lives under services/platform/*.
- No duplicate domain code outside canonical location.
- Shared API contracts live in lib/src/contracts.
- Shared enum/constants live in lib/src/enums.
- DTOs are boundary adapters, not the canonical model.
- UI-only types stay in web/mobile and never leak into shared contracts.

### 3.1 Global vs Local Shared Boundaries (Mandatory)

- lib is global pure shared library. It must not contain runtime tied to a specific host app layer (browser window/document/localStorage, service process bootstrapping details, app-shell side effects).
- web and mobile own their runtime-specific shared helpers internally:
   - web shared: browser/session/cookie/storage/view helpers that depend on browser runtime.
   - mobile shared: device/runtime helpers tied to React Native/Expo lifecycle.
- services/platform is the backend shared layer for reusable service primitives that do not justify global-ecosystem exposure in lib.
- Promotion rule to lib:
   - reusable across at least two runtime families (e.g., backend + frontend),
   - transport/contract/value-level semantics,
   - no framework-host coupling.
- If code is runtime-coupled to one host (browser, RN, Nest service process), it must stay in that host's shared layer, not in lib.

### 3.2 models Extraction Rule (Mandatory)

- models are not required one-per-service.
- Extract to models only when there is a stable, reusable projection from transport contract to consumer/display shape.
- Do not create model files for symmetry if consumers can safely use contracts directly.
- models must remain consumer-oriented (view-state/display/computed fields), never become alternative transport contracts.

### 3.3 nestjs and middleware Duplication Rule (Mandatory)

- lib/nestjs is only for framework-level cross-service primitives.
- Keep service-local middleware when policy differs per domain or depends on domain internals.
- Promote a middleware to shared only if:
   - used by >=3 services,
   - behavior can be configured without forks,
   - no domain-specific dependency,
   - has shared tests.

### 3.4 utils Value Gate (Mandatory)

- A util can live in lib only if all are true:
   - measurable reuse,
   - stable semantics,
   - clear owner,
   - deterministic/testable behavior,
   - non-trivial value.
- Single-use or host-coupled helpers must stay local and must not be exported from global barrels.

## 3.5 Codebase Structure and Modularization (Mandatory)

- File/folder structure must reflect bounded contexts and use-cases, not technical leftovers.
- Maximum one reason to change per module; split modules that mix unrelated responsibilities.
- Extraction rule: if logic is reused in 2+ places or exceeds local cognitive load, extract to a named module.
- Controller classes orchestrate only; business logic belongs in services/use-cases.
- Cross-cutting concerns (validation, mapping, auth checks, telemetry) must be extracted to shared utilities/middleware/guards.
- Adapters are mandatory at boundaries:
  - inbound: dto -> contract/use-case input
  - outbound: domain result -> contract response
- No god files: keep functions short, composable, and domain-named.
- No hidden coupling through relative deep imports between domains.
- Domain-internal imports use domain-local modules; cross-domain sharing goes only through canonical shared packages.
- Naming is semantic and stable (avoid generic names like utils2/new/final/tmp).

## 3.6 Zero Orphan Code Policy (Mandatory)

**Definition**: Orphan code is any module/service/endpoint that is defined but never invoked in any runtime path, test suite, or documented use case.

**Mandatory Audit & Purge Process** (execute once per domain, then repeat on major refactors):

1. **Inventory Phase**:
   - List all services, controllers, guards, middleware, schedulers, and utilities in `src/`.
   - List all public endpoints and their execution paths.
   - List all async jobs and scheduled tasks.
   - Execute full test suite and capture coverage report.

2. **Audit Phase** (line-by-line):
   - For each module, trace all call sites across `src/` and `test/`.
   - Cross-check with endpoint routes to confirm runtime accessibility.
   - Flag as **ORPHAN** if:
     - Zero call sites in runtime code (not in tests only).
     - Zero routes pointing to it (for controllers/endpoints).
     - Coverage 0% AND no documented reason (e.g., "placeholder for feature X").
     - Disabled artifacts (e.g., `.disabled` suffix).

3. **Decision Phase** (keep/revive/move/delete):
   - **KEEP**: Module has clear runtime responsibility and is actively used. Add a comment explaining its purpose if unclear.
   - **REVIVE**: Module exists but is disconnected (e.g., service not injected into provider array). Wire it into the DI container and create at least one integration path.
   - **MOVE**: Module belongs in shared lib or another domain. Migrate it after confirming no cross-domain imports break.
   - **DELETE**: Dead code with no roadmap. Remove completely, including tests.

4. **Enforcement Phase**:
   - Update module/provider arrays in `*.module.ts` files to confirm no undefined injects.
   - Add compiler checks: e.g., `missing-provider` linting rule or TypeScript strict mode.
   - For scheduled/async tasks: ensure they are registered in `app.module.ts` and have at least one test case.
   - Run full test suite to confirm no regressions from deletions.
   - Run coverage report: must meet global thresholds (see Testing Standards § 7).

5. **Documentation Phase**:
   - Document final decision on each audited module (keep/revive/move/delete) in commit message.
   - For revived modules: explain the new runtime path and update module comments.
   - For deleted modules: explain rationale (unused, moved to X, consolidated into Y).

**Governance**:
- This audit is **mandatory before first release** of a service and **before major refactors**.
- Use this policy as a CI guard: add a linting rule that fails the build if orphan code exists.
- Disabled modules (`.disabled` suffix) are NOT allowed in production builds; delete or revive before merge.
- Encourage developers to pair with this policy: "If you add a service, it must have at least one call site or documented reason."

**Example Application** (Auth domain):
- Found: `breach-notification.service.ts` (orphan) → **REVIVED** → wired to `compliance-admin.service.ts` + three new admin endpoints.
- Found: `deletion-purge.scheduler.ts.disabled` → **DELETED** → scheduler reactivated and integrated into `app.module.ts` + test suite.
- Found: `role.guard.ts` referenced in old endpoints but unused in modern admin auth model (system-key pattern) → **MARKED** for removal after admin endpoint audit.


## 4. Contract Governance

- Every public endpoint must have request and response schema in shared contracts.
- Client SDK must parse/validate responses against shared schemas.
- Service controllers must enforce response schema before returning payloads.
- Any contract-breaking change requires explicit versioning and migration note.
- "any" is forbidden in API boundary code.
- Mixed contract-shape fallbacks are forbidden in production paths (`foo || Foo`, `id || Id`, etc.).
- Consumers must read a single canonical shape; compatibility transformations are allowed only in explicit adapters, never inside screens/controllers/components.

## 5. Security Baseline

- Input validation in all write endpoints.
- Output contract validation in high-value endpoints (auth/trading/payments) and then all endpoints.
- Constant-time comparisons for secrets/system keys.
- Sensitive actions protected by role/system-key checks and auditable logs.
- Rate limiting for abuse-prone endpoints.
- Security headers and correlation IDs enabled in all services.

## 6. Reliability and Performance

- Health and metrics endpoints required in every service.
- Defined timeout/retry strategy for cross-service calls.
- Fail-open/fail-closed behavior documented per dependency.
- Hot paths measured by p50/p95 latency and error rate.
- Cache use must define TTL, invalidation strategy, and correctness guarantees.

## 7. Testing Standards

- Risk-based testing priority: auth > money > identity > core flows > secondary flows.
- Required layers:
  - Unit tests for core logic and edge branches.
  - Contract tests for request/response shape compatibility.
  - Integration tests for critical orchestration paths.
- Coverage target:
  - Service global: minimum 85% (statements/lines), 65% (branches), 85% (functions). Adjust by domain based on complexity.
  - Critical modules (auth, transactions, security): minimum 85%.
- **CRITICAL**: Zero orphan code enforcement —failure to maintain runtime wiring or remove dead code is a test-fail condition.
- No merge if build, test, or contract checks fail.

## 8. Delivery Productivity Standards

- Small, traceable PRs with explicit scope.
- Every change must map to one KPI: activation, retention, revenue, or reliability.
- Introduce guardrails once and reuse everywhere (shared contract, shared validator, shared client parsing).
- Avoid local one-off patterns that increase future maintenance.

## 9. Definition of Done (EEM)

A task is done only when all are true:

- Code implemented in canonical location.
- Shared contract updated (if boundary changed).
- Service validates boundary payloads.
- Client consumes typed/validated contract.
- Tests updated (unit + contract where applicable).
- Build/test/coverage gates pass.
- Operational readiness considered (logs/metrics/errors).

## 10. Migration Playbook (Service by Service)

Apply this exact sequence for each domain:

1. Inventory all public endpoints and payloads.
2. Define canonical contract schemas in lib/src/contracts.
3. Update client SDK to parse with those schemas.
4. Enforce schemas in service controller responses.
5. Add contract tests and branch tests.
6. Run build/test/coverage and fix regressions.
7. Remove duplicate/legacy structures.

## 11. Immediate Repo Actions

- Keep canonical wiki domain at services/domains/wiki.
- Remove legacy duplicate folder services/wiki after final safety check.
- Continue migration starting with auth, then remaining domains.

## 12. Nazi Engineer Migration Doctrine (Absolute)

This section is binding when product leadership explicitly requests "ingeniero nazi" mode.

- Zero adapters at transport boundaries: remove contract-to-model translator layers in runtime paths.
- Zero normalizers for casing: no runtime camelCase <-> PascalCase conversion in API ingress/egress.
- One canonical wire format everywhere: PascalCase only.
- DTOs, contracts, API payloads, and service boundary objects must use identical PascalCase property names.
- Any mixed-shape fallback is forbidden (`foo || Foo`, `id || Id`, dual payload writers).

### 12.1 Mandatory Execution Order (No Skips)

1. Database schema and enum canonicalization.
2. Shared DTOs and contracts migration to full PascalCase.
3. Inventory, trading, auth, and remaining microservices migration (controller/service/validator paths).
4. Shared lib API clients migration to direct PascalCase contract consumption.
5. Mobile and web migration to direct PascalCase consumption.
6. Deletion of adapter/normalizer files and dead compatibility code.

### 12.2 Hard Validation Gates

- Build must pass for each migrated domain before moving to the next domain.
- Contract tests must assert PascalCase keys only.
- Any endpoint accepting camelCase keys is a release blocker.
- Any client writer emitting camelCase keys is a release blocker.
- No merge while adapter/normalizer compatibility code remains in migrated domains.

### 12.3 Enum Editing Rule (UI)

- Any editable field backed by enum in shared DTO/contracts must be rendered as selector controls.
- Manual free-text input for enum-backed fields is forbidden.
- Selector options must come from canonical enum/domain option definitions.
