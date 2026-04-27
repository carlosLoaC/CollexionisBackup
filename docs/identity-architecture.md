# Identity Architecture Standard
## Collexionis Platform — Immutable Engineering Contract v1.0

---

## 1. Single Identity Contract

Every authenticated request in this platform carries **exactly one authoritative identity** for the requesting actor:

```
actorId  →  canonical UUID of the authenticated Actor record
```

This is the **only** accepted form of request identity. There is no fallback, no alias, no secondary path.

---

## 2. Canonical Flow

```
Client Login
  └── Supabase Auth
        └── authUserId (Supabase UID) — used internally by auth service ONLY
              └── Actor record created / resolved  (auth service boundary)
                    └── actorId = Actor.id (UUID v4/v7)
                          └── JWT issued with claims:
                                  activeActorId: <actorId>   ← primary
                                  actorId: <actorId>         ← legacy compat

↓

Every API Request
  ├── Authorization: Bearer <JWT>
  └── X-Actor-Id: <actorId>        ← extracted by shared middleware
```

### Invariants
1. `actorId` is a valid UUID v4 or v7.
2. If the JWT contains `activeActorId` or `actorId` claim, it **must equal** the `X-Actor-Id` header. Any mismatch is an immediate `401 Unauthorized`.
3. No service may resolve actor identity from `authUserId`, `sub`, `profileId`, or any other alias at request time.
4. Auth service is the **only** context allowed to use `authUserId` (for Actor creation / Supabase <> DB correlation). That boundary ends at the auth service.

---

## 3. Middleware Hierarchy (NestJS)

All domain services **must** apply the following middleware chain (in order):

```
ExtractUserIdMiddleware          ← from @collexionis/lib/nestjs — populates X-Actor-Id
CorrelationIdMiddleware          ← request tracing
SecurityHeadersMiddleware        ← HSTS, CSP, etc.
AuditLoggingMiddleware           ← optional, recommended in production
RateLimitMiddleware              ← uses X-Actor-Id as rate-limit key
```

The `ExtractUserIdMiddleware` from `lib` is the **single source of truth** for header canonicalization. Do not re-implement header extraction in service code.

### Module pattern (mandatory)

```typescript
configure(consumer: MiddlewareConsumer) {
  consumer
    .apply(
      ExtractUserIdMiddleware,
      CorrelationIdMiddleware,
      SecurityHeadersMiddleware,
      AuditLoggingMiddleware,
      RateLimitMiddleware,
    )
    .forRoutes('*');
}
```

---

## 4. Controller Contract

### Mandatory pattern for authenticated mutating endpoints

```typescript
import { resolveRequiredActorIdFromRequest } from '../common/auth-context.util';

@Post()
async create(@Body() dto: CreateDto, @Req() req: Request): Promise<Result> {
  const actorId = resolveRequiredActorIdFromRequest(req, this.logger, 'service.entity.create');
  return this.entityService.create(dto, actorId);
}
```

### Optional actor (for read endpoints that enrich with inventory data)

```typescript
import { resolveOptionalActorIdFromRequest } from '../common/auth-context.util';

@Get(':id')
async findById(@Param('id') id: string, @Req() req: Request) {
  const actorId = resolveOptionalActorIdFromRequest(req, this.logger, 'service.entity.findById');
  return this.entityService.findById(id, actorId);
}
```

### Enforcement function (canonical implementation in `social` and `wiki`)

The auth-context util must:
1. Assert `Authorization` header present.
2. Assert `X-Actor-Id` header present and is a valid UUID (v4/v7 regex).
3. Decode JWT payload; if `activeActorId` or `actorId` claim is present and is a UUID, assert it equals the header value.
4. Throw `401 UnauthorizedException` on any failure — never silently skip.

---

## 5. Forbidden Patterns

The following patterns are **strictly prohibited** across the entire codebase:

| Forbidden | Reason |
|---|---|
| `actorId \|\| dto.suggestedBy` | Body-supplied identity bypasses authentication |
| `actorId \|\| req.query.actorId` | Query param identity bypasses authentication |
| `actor.findUnique({ where: { authUserId: userId } })` at request time | Identity alias resolution at runtime |
| `profile.findFirst({ OR: [{ id: userId }, { authUserId: userId }] })` | Alias expansion in ownership checks |
| `user?.sub \|\| user?.authUserId` in rate limiters | Non-canonical rate-limit key allows bypass |
| Optional `@Headers('x-actor-id') actorId?: string` on mutating endpoints | Silent unauthenticated writes |
| Inline `req.headers['x-actor-id']` casts without validation | Bypasses UUID and consistency checks |

---

## 6. Service Auth-Context Utilities

Each domain service that has authenticated endpoints maintains a local `auth-context.util.ts` with the following exports:

- `resolveRequiredActorIdFromRequest(req, logger, context): string` — throws `401` if identity is absent or invalid
- `resolveOptionalActorIdFromRequest(req, logger, context): string | undefined` — throws `401` only if partial credentials present (auth without actor or vice versa)

These utilities are the **only permitted extraction path** after the middleware has already run. They add UUID validation and token/header consistency checks as a defense-in-depth layer.

Services with shared extraction utility:
- `services/domains/trading/src/common/auth-context.util.ts`
- `services/domains/wiki/src/common/auth-context.util.ts`
- `services/domains/social/src/common/auth-context.util.ts`

---

## 7. Rate Limiter Identity Key

All `RateLimitMiddleware` implementations must use `X-Actor-Id` as the primary identifier key:

```typescript
private getIdentifier(req: Request): string {
  const actorIdHeader = req.headers['x-actor-id'];
  const actorId = Array.isArray(actorIdHeader) ? actorIdHeader[0] : actorIdHeader;
  const normalizedActorId = String(actorId || '').trim();
  if (normalizedActorId) return normalizedActorId;
  // SECURITY: Do NOT use x-forwarded-for — leftmost entry is user-controlled
  return req.ip || req.socket?.remoteAddress || 'unknown';
}
```

**Never** use `user.sub`, `user.authUserId`, or `x-forwarded-for` as rate-limit key.

---

## 8. System/Admin Endpoints (x-system-key pattern)

Internal admin endpoints that are callable by system services (automatics, reconcile jobs) use a separate `X-System-Key` header for service-to-service authentication.

These endpoints **still require** `X-Actor-Id` when an actor context is needed for audit purposes (who approved/rejected), passed as a header (not query parameter):

```typescript
@Patch(':id/approve')
async approve(
  @Headers('x-system-key') systemKey: string,
  @Headers('x-actor-id') actorIdHeader: string,
  ...
) {
  await this.assertValidSystemKey(systemKey, 'approve');
  const actorId = assertActorIdHeader(actorIdHeader);  // UUID validation, no query fallback
  ...
}
```

`actorId` **must not** be passed as a query parameter in admin operations.

---

## 9. Auth Service Exception

The `auth` domain service is the **sole exception** to the "no authUserId at runtime" rule:

- It is responsible for correlating Supabase `authUserId` → `Actor.id` (UUID) at account creation and login.
- Its endpoints operate on Supabase JWT tokens (pre-actor-resolution stage).
- After actor resolution, all downstream calls use canonical `actorId` only.

---

## 10. Compliance Checklist (per service)

Before deploying any service, verify:

- [ ] `ExtractUserIdMiddleware` is first in middleware chain
- [ ] No controller uses `@Headers('x-actor-id') actorId?: string` on mutating endpoints
- [ ] No controller reads `req.headers['x-actor-id']` directly without UUID + consistency check
- [ ] No service calls `resolveUserAliases` or expands `authUserId` at request time
- [ ] `actorId || body.suggestedBy` pattern absent
- [ ] `actorId` query parameter fallback absent
- [ ] Rate limiter key starts with `X-Actor-Id` header, not `user.sub` or `authUserId`
- [ ] Auth-context util validates UUID and token/header consistency

---

## 11. Build Gate

All domain services must pass `tsc --project tsconfig.json` with zero errors before merge.
No `@ts-ignore` or `any` casts may mask identity contract violations.

---

## 12. Contract Casing Golden Rule (Modo Ingeniero Nazi)

All backend API contracts and endpoint payloads are **PascalCase only**.
No dual-shape compatibility layer is allowed.
No runtime alias mapping between `camelCase` and `PascalCase` is allowed in transport boundaries.

### Mandatory rules
1. Controllers and services must serialize response payloads in PascalCase.
2. Shared contract files in `lib/src/contracts` must declare PascalCase fields exactly as returned by the backend.
3. Web and mobile consumers of raw contract envelopes must read PascalCase keys only.
4. Any client-side view-model transformation is allowed **after** successful contract validation, but the transport contract remains PascalCase.
5. New endpoints must be rejected in review if they introduce camelCase payload keys.
6. Existing endpoints discovered with non-Pascal payloads must be migrated at source, not patched with fallback parsing.

### Forbidden patterns
- `foo ?? Foo` and `Foo ?? foo` in contract consumers.
- Mixed-case schema acceptance (`z.object({ foo }).passthrough()` to tolerate `Foo`).
- Silent alias mappers at API boundaries that hide contract drift.

### Review gate
A PR is non-compliant if any of the following is true:
- Endpoint response keys are not PascalCase.
- Contract parser accepts mixed key casing for the same semantic field.
- Consumer code relies on fallback casing for required contract data.

This rule is immutable unless superseded by a versioned architecture decision approved by platform owners.
