# Auth Service Comprehensive Compliance & Security Audit

**Date:** April 13, 2026  
**Scope:** Auth Domain Service (services/domains/auth)  
**Analysis Level:** Thorough (code-level review)  
**Status:** Pre-Production Assessment

---

## Executive Summary

The auth service implements **solid foundational security** with proper JWT validation, rate limiting, and password reset flows. However, **critical gaps exist** in compliance instrumentation (GDPR/CCPA), audit trail completeness, and data governance that must be **resolved before production launch**.

### Critical Findings
- ✅ **Strong:** Rate limiting, JWT validation, password hashing (Supabase managed), security headers
- ⚠️ **Partial:** Audit logging exists but incomplete around deletion & sensitive actions
- ❌ **Missing:** Data export endpoints, deletion audit trails, consent tracking, password policy enforcement
- ❌ **Missing:** Event streams for market analysis and compliance reporting

---

## 1. AUDIT LOGGING POINTS ANALYSIS

### 1.1 Implemented Audit Events

#### In `IndividualService`:

| Event | Trigger | Data Logged | Scope |
|-------|---------|-------------|-------|
| `pioneer_onboarding` | Email verification complete for pioneer | actorId, profileId, metadata (pioneer flag, legacy betaFounder) | Actor/Profile creation |
| `pioneer_play_sync_success` | Pioneer synced to Google Play tester group | actorId, profileId, email, sync metadata, status | Pioneer onboarding |
| `pioneer_play_sync_failed` | Pioneer sync failed | actorId, profileId, email, error details | Pioneer onboarding |
| (Implicit) Email verification | Via ActorOrchestrationService cascade | Logged via reputation event only (not audit) | Verification flow |

#### In `AuditLoggingMiddleware`:
- **HTTP Requests:** `method`, `path`, `statusCode`, `duration`, `userId`, `userRole`, `ip`, `userAgent`
- **Scope:** All requests (if `HTTP_AUDIT_LOG` enabled, defaults to dev-only)
- **Issue:** JSON structured logging at request/response level; no semantic action-level events

### 1.2 **CRITICAL GAPS in Audit Events**

#### Signup Flow
```
❌ NO audit event for:
  - User account creation in Supabase
  - Email verification code generation/validation attempts
  - Verification code locked (after 5 failed attempts)
  - Email confirmed status change
  - Actor cascade creation (when email verified)
```

#### Sign-In Flow
```
⚠️ PARTIAL audit via HTTP middleware
  - IP, user-agent, timestamp recorded at HTTP level
❌ NO application-level audit for:
  - Authentication success/failure (reason)
  - Session creation timestamp
  - Failed login attempts per user (brute-force tracking)
  - LastActiveAt updates (recorded but not audited in AuditLog table)
```

#### Password Management
```
❌ NO audit events for:
  - Password reset request (requestPasswordReset)
  - Password reset code generated/validated
  - Password reset code lock-out (5 failed attempts → 15 min lock)
  - Password updated successfully (resetPasswordWithCode)
  - Admin password reset (resetPassword via system key)
  - Password complexity/requirements NOT ENFORCED
```

#### Account Deletion
```
❌ NO audit trail for:
  - Deletion request initiated
  - Actor.authUserId set to NULL
  - Actor.status set to DISABLED
  - Data preservation decisions
  - Inventory/profile data retention strategy
  - Supabase user deletion (hard delete - irrecoverable)
```

#### Session Management
```
❌ NO audit for:
  - Refresh token use (sign-in via refresh)
  - Sign-out / token invalidation
  - Session expiration tracking
  - Concurrent session limits (not enforced)
```

---

## 2. SECURITY GAPS & MISSING PROTECTIONS

### 2.1 Password Security

| Aspect | Current State | Issue | Production Risk |
|--------|---------------|-------|-----------------|
| **Hashing** | Supabase-managed (bcrypt) | ✅ Industry standard | Low |
| **Password Policy** | None enforced | ❌ No min length, complexity, history | **HIGH** |
| **Minimum Length** | Not specified | ❌ Could be 1 character | **HIGH** |
| **Complexity** | Not required | ❌ No uppercase, numbers, symbols | **MEDIUM** |
| **Expiration** | Not implemented | ❌ No forced rotation | MEDIUM |
| **Breach Detection** | Not implemented | ❌ No HaveIBeenPwned integration | MEDIUM |

**Action Required:**
```
ADD password validation rules:
  - Minimum 8 characters
  - At least one uppercase letter
  - At least one number
  - At least one special character (!@#$%^&*)
  - Check against common password list
  - Check against HaveIBeenPwned API
```

### 2.2 JWT / Session Security

| Aspect | Current State | Setting | Risk |
|--------|---------------|---------|------|
| **JWT Secret** | SUPABASE_JWT_SECRET | Loaded from env | ✅ Acceptable |
| **Expiration** | Supabase-managed (default 3600s) | ❌ Not explicitly configured | MEDIUM |
| **Refresh Token TTL** | Supabase-managed | ❌ Not explicitly configured | MEDIUM |
| **Token Validation** | `JwtStrategy` validates signature | `ignoreExpiration: false` ✅ | Low |
| **Token Revocation** | Supabase signOut deletes session | ✅ Covered | Low |
| **Concurrent Sessions** | No limit enforcement | ❌ User can have unlimited active tokens | MEDIUM |

**Code Review - JWT Strategy:**
```typescript
// services/domains/auth/src/strategies/jwt.strategy.ts
ignoreExpiration: false,  // ✅ Good
secretOrKey: SUPABASE_JWT_SECRET,  // ✅ Good
```

**Missing:**
```
❌ Explicit JWT expiration configuration (relies on Supabase defaults)
❌ Refresh token expiration enforcement
❌ Blacklist/revocation tracking beyond sign-out
❌ Token rotation on refresh
```

### 2.3 Verification Code Security

| Aspect | Details | Assessment |
|--------|---------|------------|
| **Code Length** | 6 digits (100,000 combinations) | ⚠️ Moderate (0.001% guess on single attempt) |
| **TTL** | 10 minutes | ✅ Industry standard |
| **Attempt Limit** | 5 failed attempts | ✅ Reasonable |
| **Lock Duration** | 15 minutes after 5 failures | ✅ Good |
| **HMAC Hashing** | `timingSafeEqual` comparison | ✅ Timing-attack resistant |
| **Rate Limiting** | 60-second cooldown between code requests | ✅ Good |
| **Storage** | Redis (preferred) or in-memory | ⚠️ In-memory fallback is single-instance |

**Issue:**
```
⚠️ In-memory fallback (verificationCodes Map) is not distributed:
  - If service scales to multiple instances → codes won't sync
  - In-memory codes cleared on restart
  - No persistent backup if Redis fails
```

### 2.4 Encryption & Sensitive Data Storage

| Field | Component | Encryption | Issue |
|-------|-----------|-----------|-------|
| Password | Supabase Auth | ✅ Bcrypt | None |
| Email | Profile + Actor | ❌ Plain text | Searchable but acceptable for auth flow |
| Verification Code | Redis/Memory | ✅ HMAC-SHA256 hashed | None |
| Password Reset Code | Redis/Memory | ✅ HMAC-SHA256 hashed | None |
| IP Address | AuditLog.ipAddress | ❌ Plain text | ⚠️ PII, needs anonymization/hashing for GDPR |
| User Agent | AuditLog.userAgent | ❌ Plain text | ⚠️ Lightweight PII |
| Refresh Token | Supabase | ✅ Opaque token | Secure |

**GDPR/CCPA Issue:**
```
❌ IP addresses and user agents logged in plain text in AuditLog
  - GDPR: IP = Personal Data, needs legal basis (~Art. 6)
  - CCPA: Requestable as part of data export
  - Recommendation: Hash IPs (salt with key), truncate user agents
```

### 2.5 Security Headers

✅ **Well implemented:**
```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 0
Content-Security-Policy: strict defaults
Referrer-Policy: no-referrer
Permissions-Policy: geolocation=(), microphone=(), camera=()
HSTS: max-age=31536000 (production)
Cache-Control: no-store, no-cache (for /auth routes)
```

---

## 3. GDPR/CCPA COMPLIANCE GAPS

### 3.1 Legal Basis & Consent

**Current State:** ❌ Not Implemented

```
Missing:
  - No ConsentGiven table in Prisma schema
  - No consent tracking for processing (signup, email, profile)
  - No Terms of Service acceptance recorded
  - No Privacy Policy acknowledgment tracked
  - No cookie consent before profile creation
```

**Required Additions:**
```sql
-- Table: UserConsent (GDPR Art. 7)
CREATE TABLE UserConsent (
  id UUID PRIMARY KEY,
  actorId VARCHAR REFERENCES Actor(id),
  consentType VARCHAR (e.g., 'TERMS', 'PRIVACY', 'MARKETING', 'COOKIES'),
  version VARCHAR (e.g., 'v1.0'),
  given BOOLEAN,
  givenAt TIMESTAMP,
  revokedAt TIMESTAMP,
  ipAddress INET (anonymized),
  userAgent VARCHAR (truncated),
  
  UNIQUE(actorId, consentType)
);

-- Table: ConsentAudit
CREATE TABLE ConsentAudit (
  id UUID PRIMARY KEY,
  userConsentId UUID REFERENCES UserConsent(id),
  action VARCHAR ('GIVEN', 'REVOKED'),
  timestamp TIMESTAMP,
  ipAddress INET,
  metadata JSON
);
```

### 3.2 Data Export Endpoints (GDPR Art. 15)

**Current State:** ❌ Not Implemented (except pioneer export)

```
❌ NO endpoints for:
  - Personal data export (user's own data)
  - Export format: JSON/XML
  - Includes: Profile, Actor, Settings, AuditLog, Consents
  - Includes: Associated trading history, wishlists, inventory
```

**Partial Implementation:**
```typescript
// ✅ exists but system-key protected:
async exportPioneers(systemKey: string)  
  // Returns: authUserId, email, username, displayName, countryCode, pioneer status
  // NOT intended for user-initiated GDPR export
```

**Need:**
```typescript
async exportMyData(authUserId: string): Promise<{
  user: {
    id, email, email_confirmed_at, created_at, last_sign_in_at
  },
  profile: Profile,
  actor: Actor,
  settings: UserSettings,
  auditLogs: AuditLog[],
  consents: UserConsent[],
  inventory: {
    collections: UserCollection[],
    items: UserItem[],
    itemVersions: UserItemVersion[]
  },
  social: {
    wishlists: Wishlist[],
    following: Follow[],
    followers: Follow[]
  },
  transactions: TradingTransaction[]
}>

Endpoint: GET /api/individual/auth/export/data (requires JWT)
Format: JSON (downloadable)
Retention: 30 days before auto-deletion
```

### 3.3 Account Deletion / Right to be Forgotten (GDPR Art. 17)

**Current State:** ⚠️ Partial Implementation

```typescript
// Exists but incomplete:
async deleteAccount(authUserId: string)
  1. ✅ Calls deleteLocalAccountData() → soft-deletes actor linkage
  2. ✅ Sets Actor.status = DISABLED, Actor.authUserId = NULL
  3. ✅ Calls supabase.deleteUser() → hard-deletes auth user
  4. ❌ NO AuditLog entry tracking the deletion request/date
  5. ❌ NO record of what was preserved vs. deleted
  6. ❌ NO grace period for recovery
  7. ❌ NO verification that Supabase deletion succeeded
  8. ❌ Profile + inventory data still owned by disabled actor (not deleted)
```

**GDPR Interpretation Issue:**
> "Right to be forgotten" ≠ "preserve all data under NULL authUserId"
> 
> Current approach preserves inventory forever. GDPR allows if:
> - Legal obligation to retain (e.g., tax records, disputes)
> - User explicitly consented to preservation
> - Clear data retention policy published

**Required:**
```
ADD:
  - Deletion audit trail (deletion_requested, deletion_executed_at)
  - 30-day grace period (mark as "DELETION_PENDING")
  - Notify user if data cannot be deleted (inventory, transactions)
  - Auto-permanent-delete after grace period
  - Confirm Supabase deletion success
```

### 3.4 Data Breach Notification (GDPR Art. 33-34, CCPA)

**Current State:** ❌ Not Implemented

```
Missing:
  - No breach notification procedure
  - No data incident log table
  - No notification template
  - No authority reporting endpoint
  - No customer notification mechanism
```

### 3.5 Data Retention & Purge Policies

**Current State:** ❌ Not Explicit

```
Undefined retention periods:
  - AuditLog: Forever? (No TTL)
  - Verification codes: 10 min (correct)
  - Password reset codes: 10 min (correct)
  - Failed login attempts: Implicit in rate-limit store (expires)
  - Inactive accounts: No deletion policy
```

**Recommendation:**
```
Define retention schedule:
  - AuditLog: 7 years (financial/legal compliance)
  - Failed attempts: 30 days
  - Unverified accounts: 30 days (auto-delete)
  - Deleted accounts: Purge after 30-day grace period
```

---

## 4. DATA ENDPOINTS FOR COMPLIANCE

### 4.1 Missing User-Initiated Endpoints

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/auth/export/data` | GET | GDPR Art. 15 data export | ❌ Missing |
| `/auth/export/data-download` | GET | Trigger ZIP/JSON download | ❌ Missing |
| `/auth/delete-account` | DELETE | GDPR Art. 17 right to be forgotten | ⚠️ Partial (no grace period, no audit trail) |
| `/auth/consent/history` | GET | View consent history | ❌ Missing |
| `/auth/consent/revoke` | POST | Revoke specific consent | ❌ Missing |
| `/auth/privacy-log` | GET | View audit entries mentioning user | ❌ Missing |

### 4.2 Missing Admin/Compliance Endpoints

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/admin/export/users-for-audit` | GET (system-key) | Export all users for compliance audit | ❌ Missing |
| `/admin/export/deleted-users-log` | GET (system-key) | Audit trail of deletions | ❌ Missing |
| `/admin/export/consent-violations` | GET (system-key) | Users without required consents | ❌ Missing |
| `/admin/compliance/data-breach` | POST (system-key) | Record a data breach | ❌ Missing |

---

## 5. EVENT STREAMS FOR MARKET ANALYSIS

### 5.1 Currently Missing Event Types

```
❌ No structured event streaming for:
  - Signup source/funnel stage (direct signup vs. pioneer list import)
  - Email verification time-to-completion
  - Password reset request frequency (churn indicator)
  - User geography distribution (via IP geolocation)
  - Authentication failure rates (bot/attack detection)
  - Session duration and activity patterns
  - Feature adoption (context retrieval calls)
  - Cohort analysis (pioneer vs. standard User)
  - Churn signals (account deletions, inactivity)
```

### 5.2 Recommended Event Schema

```typescript
interface AuthEvent {
  eventId: string;  // UUID
  eventType: 'signup' | 'signin' | 'verify_email' | 'password_reset' | 'account_deleted' | 'session_refresh';
  timestamp: ISO8601;
  authUserId: string;  (hashed for analytics)
  actorId: string;  (if applicable)
  source: 'web' | 'mobile' | 'admin';
  country?: string;  (geo-derived from IP, not stored raw)
  cohort?: 'pioneer' | 'standard';
  metadata: {
    attemptNumber?: number;  (for retries)
    errorCode?: string;
    duration?: number;  (ms)
    sessionLength?: number;
  };
}
```

**Integration Point:** Log to Kafka/EventBridge → Analytics warehouse (Segment, Mixpanel, or internal)

---

## 6. MISSING COLUMNS & SCHEMA ADDITIONS

### 6.1 In `AuditLog` Table

```sql
Current columns:
  id, actorId, profileId, action, entity, entityId, ipAddress, userAgent, metadata, createdAt

Add:
  ❌ severity: VARCHAR (CRITICAL, HIGH, WARNING, INFO)  -- for filtering alerts
  ❌ authUserId: VARCHAR  -- link to Supabase user for deletion audit
  ❌ reason: TEXT  -- why action was taken (e.g., "user_initiated", "1-day_inactivity")
  ❌ result: VARCHAR (SUCCESS, FAILURE)  -- for tracking failures
  ❌ error_code: VARCHAR  -- standardized error identifier
  ❌ resource_version: INT  -- for optimistic locking / audit trail
  ❌ previousValue: JSON  -- what changed (for compliance)
  ❌ ipHash: VARCHAR  -- hashed IP for GDPR compliance
```

### 6.2 New Tables Required

```sql
-- Consent tracking
CREATE TABLE IF NOT EXISTS user_consent (
  id UUID PRIMARY KEY DEFAULT uuid(),
  auth_user_id VARCHAR NOT NULL UNIQUE,
  terms_accepted_at TIMESTAMP,
  privacy_accepted_at TIMESTAMP,
  marketing_optout_at TIMESTAMP,
  cookies_accepted_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  
  FOREIGN KEY (auth_user_id) REFERENCES auth.users(id)
);

-- Account deletion requests
CREATE TABLE IF NOT EXISTS account_deletion_request (
  id UUID PRIMARY KEY DEFAULT uuid(),
  auth_user_id VARCHAR NOT NULL,
  actor_id VARCHAR,
  requested_at TIMESTAMP DEFAULT now(),
  requested_by VARCHAR DEFAULT 'self',  -- 'self' or admin user ID
  status VARCHAR DEFAULT 'PENDING',  -- PENDING, SCHEDULED, COMPLETED, FAILED
  grace_period_end TIMESTAMP,
  deleted_at TIMESTAMP,
  deletion_reason TEXT,
  preserved_data JSON,  -- what was kept for legal reasons
  verification_code_for_cancel VARCHAR,
  cancel_until TIMESTAMP,
  
  FOREIGN KEY (auth_user_id) REFERENCES auth.users(id),
  FOREIGN KEY (actor_id) REFERENCES public.actor(id)
);

-- Login attempts (for brute-force tracking)
CREATE TABLE IF NOT EXISTS login_attempt (
  id UUID PRIMARY KEY DEFAULT uuid(),
  auth_user_id VARCHAR,  -- NULL if user not found
  email VARCHAR,
  ip_hash VARCHAR,  -- hashed IP
  success BOOLEAN,
  failure_reason VARCHAR,  -- 'invalid_password', 'user_not_found', 'account_disabled'
  attempted_at TIMESTAMP DEFAULT now(),
  
  INDEX (email, attempted_at),
  INDEX (ip_hash, attempted_at),
  INDEX (auth_user_id, attempted_at)
);

-- Compliance audit events
CREATE TABLE IF NOT EXISTS compliance_event (
  id UUID PRIMARY KEY DEFAULT uuid(),
  event_type VARCHAR,  -- 'DATA_EXPORT', 'ACCOUNT_DELETION', 'CONSENT_REVOCATION', 'BREACH_NOTIFICATION'
  auth_user_id VARCHAR,
  actor_id VARCHAR,
  request_timestamp TIMESTAMP DEFAULT now(),
  completion_timestamp TIMESTAMP,
  status VARCHAR,  -- SUBMITTED, IN_PROGRESS, COMPLETED, FAILED
  request_metadata JSON,
  response_metadata JSON,
  
  INDEX (event_type, request_timestamp),
  INDEX (auth_user_id, request_timestamp)
);
```

---

## 7. RATE LIMITING ANALYSIS

### 7.1 Current Configuration

✅ **Well Implemented:**

| Route | Max Requests | Window | Purpose |
|-------|--------------|--------|---------|
| `/auth/signin\|signup` | 12 | 15 min | Brute-force protection |
| `/auth/email/verify\|resend` | 10 | 15 min | Prevent code spam |
| `/auth/password/reset` | 8 | 15 min | Password reset attack protection |
| `/webhooks` | 60 | 5 min | Webhook endpoint |
| Default (all others) | 120 | 15 min | Global rate limit |

**Backend:** Upstash Redis (distributed, production-ready)  
**Fallback:** In-memory store (with DoS prevention: max 10,000 entries)  
**Fail Open:** Yes (allows requests if Redis times out)

**Assessment:** ✅ SOLID

---

## 8. GUARDS & ENDPOINT PROTECTION

### 8.1 Guard Implementation

```typescript
// JwtAuthGuard: Validates JWT signature + expiration
// RoleGuard: Checks required roles from Reflector metadata

Current coverage:
  ✅ DELETE /account → JwtAuthGuard (authenticated users only)
  ✅ GET /context → JwtAuthGuard
  ✅ GET /me → JwtAuthGuard
  ✅ POST /signout → JwtAuthGuard
  
  ⚠️ POST /signup → NO GUARD (public, correct)
  ⚠️ POST /signin → NO GUARD (public, correct)
  ❌ System endpoints (export, resetPassword) → Protected by x-system-key header only
     Should ALSO have system role in JWT or separate service boundary
```

### 8.2 x-system-key Header Issues

```typescript
// Current validation:
private assertSystemKey(systemKey?: string) {
  const expected = configService.get('SYSTEM_API_KEY');
  // ✅ Uses timingSafeEqual to prevent timing attacks
  // ⚠️ But: Passed as HTTP header, vulnerable to interception unless TLS enforced
}

Affected endpoints:
  - DELETE /users/:userId (admin delete)
  - POST /password/reset (admin password reset)
  - POST /export/pioneers (pioneer export)
  - POST /sync-pioneer-by-email (pioneer sync)
  - POST /export/pioneers (export)
```

**Recommendation:** Consider separate admin service or JWT role claims instead of shared key.

---

## 9. CORRELATION TRACING

✅ **Well Implemented:**

```
CorrelationIdMiddleware:
  - Generates UUID or accepts x-correlation-id header
  - Propagates in response headers
  - Enables distributed tracing across services
```

---

## 10. PRODUCTION READINESS CHECKLIST

### CRITICAL (Must Fix Before Launch)

- [ ] **Password Policy Enforcement**
  - Add validator: min 8 chars, 1 uppercase, 1 number, 1 special
  - Check against common password list (e.g., rockyou.txt)
  - Validate on signup AND password reset
  
- [ ] **Audit Trail for Account Deletion**
  - Log deletion request in AuditLog with severity=CRITICAL
  - Record grace period start/end
  - Track what data was preserved and why
  
- [ ] **Consent Tracking**
  - Create user_consent table
  - Require checkbox on signup (Terms + Privacy)
  - Log all consent changes in AuditLog
  
- [ ] **IP Address & Personal Data Anonymization**
  - Hash IP addresses in AuditLog using algorithm + salt
  - Truncate user-agent strings (first 50 chars)
  - Document legal basis for logging (Art. 6 GDPR)

- [ ] **GDPR Data Export Endpoint**
  - Implement GET /auth/export/data (authenticated)
  - Return JSON with: profile, settings, audit logs, consents, inventory summary
  - Make downloadable as ZIP with JSON
  - Document 30-day retention before deletion

### HIGH PRIORITY (Before Public Beta)

- [ ] **Account Deletion Grace Period**
  - 30-day grace period before permanent deletion
  - Send confirmation email
  - Allow cancellation via link
  - Auto-purge after grace period
  
- [ ] **Login Attempt Tracking**
  - Track failed logins per email + IP
  - Lock account after 10 failed attempts (24 hrs)
  - Notify user of suspicious activity
  
- [ ] **Explicit JWT Configuration**
  - Override Supabase defaults with explicit TTL
  - Document token lifetimes in README
  - Implement rotation on refresh
  
- [ ] **Event Stream Integration**
  - Define event schema (see section 5.2)
  - Emit to Kafka/EventBridge on auth actions
  - Connect to analytics warehouse
  
- [ ] **Breach Notification Procedure**
  - Create incident response template
  - Document 72-hour GDPR notification requirement
  - Add compliance_event table
  - Create admin endpoint for breach reporting

### MEDIUM PRIORITY (Before Public Release)

- [ ] **Password Breach Detection**
  - Integrate HaveIBeenPwned API on signup/reset
  - Flag if password found in breaches
  
- [ ] **Enhanced Audit Logging**
  - Fix: Add severity, authUserId, reason, result columns
  - Log all sensitive actions (email change, role change, etc.)
  - Implement audit log retention policy
  
- [ ] **Admin Compliance Endpoints**
  - GET /admin/export/users-for-audit (system-key)
  - GET /admin/export/deleted-users-log (system-key)
  - GET /admin/compliance/data-breach-status
  
- [ ] **Concurrent Session Limits**
  - Limit to N active tokens per user (default: 3)
  - Log when old tokens are revoked
  
- [ ] **Session Timeout**
  - Implement absolute timeout (e.g., 30 days max)
  - Implement idle timeout (e.g., 30 min)
  - Notify user before expiration

---

## 11. ARCHITECTURE RECOMMENDATIONS

### 11.1 Service Dependencies

Current flow is correct:
```
Auth Service (JWT validation) 
  ↓
Individual Service (actor context) 
  ↓
Business Logic Services (inventory, trading, etc.)
```

But **data export should integrate with**:
```
Auth Service
  → Calls Inventory Service: userCollections, userItems, userItemVersions
  → Calls Trading Service: transactionHistory
  → Aggregates into singleExportBundle
```

### 11.2 Separate Compliance Service (Optional but Recommended)

For mature systems:
```
ComplianceService
  - Handles right-to-be-forgotten orchestration
  - Manages data retention policies
  - Coordinates deletion across all services
  - Produces compliance reports
  - Tracks GDPR/CCPA expirations
```

---

## 12. TESTING GAPS

### Not Verified (Code Inspection Can't Confirm)

- [ ] Password policy validation (needs test)
- [ ] JWT expiration enforcement (needs integration test)
- [ ] Rate limit handling at scale (load test)
- [ ] Redis failover to in-memory (chaos test)
- [ ] Supabase key rotation (procedure doc)
- [ ] Account deletion cascades (transactional test)
- [ ] Email verification code security (penetration test)

---

## 13. CONFIGURATION CHECKLIST for Deployment

### Environment Variables Required

```bash
# Supabase
SUPABASE_URL=https://project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_JWT_SECRET=your-super-secret-key

# System Key (for inter-service calls)
SYSTEM_API_KEY=<random-32-byte-string>

# Email Service
EMAIL_SERVICE_URL=https://email-service:3002
AUTH_EMAIL_DELIVERY_TIMEOUT_MS=12000
AUTH_EMAIL_DELIVERY_BACKOFF_MS=0,5000,15000,45000

# Redis (for verification codes & rate limiting)
UPSTASH_REDIS_REST_URL=https://durable-...redisdata.com
UPSTASH_REDIS_REST_TOKEN=...

# Logging & Compliance
HTTP_AUDIT_LOG=true  (production: true, dev: optional)
LOG_LEVEL=info  (production: warn, dev: debug)

# Rate Limiting Failover
UPSTASH_RATELIMIT_TIMEOUT_MS=250
UPSTASH_RATELIMIT_FAIL_OPEN=true  (allow requests if Redis down)

# Node Environment
NODE_ENV=production
```

### Production Checklist

- [ ] All secrets in secure vault (not git)
- [ ] HTTPS enforced (TLS 1.3)
- [ ] HSTS headers enabled (43200+ seconds)
- [ ] CORS configured to trusted origins only
- [ ] Rate limiting active
- [ ] Audit logging enabled
- [ ] Database backups automated (daily)
- [ ] Supabase backups enabled (point-in-time recovery)
- [ ] Monitoring alerts for:
  - Auth failures > 10 in 5 min
  - Rate limit hits > 50 in 5 min
  - Deletion requests (manual review)
- [ ] Security scanning in CI/CD (SAST, dependency scan)

---

## SUMMARY TABLE: Compliance Status

| Area | Status | Priority | Effort |
|------|--------|----------|--------|
| **Audit Logging** | ⚠️ Partial | HIGH | Medium |
| **Password Policy** | ❌ Missing | CRITICAL | Low |
| **JWT Security** | ✅ Good | - | - |
| **Rate Limiting** | ✅ Excellent | - | - |
| **Security Headers** | ✅ Excellent | - | - |
| **Consent Tracking** | ❌ Missing | CRITICAL | High |
| **Data Export (GDPR)** | ❌ Missing | CRITICAL | High |
| **Account Deletion Audit** | ❌ Missing | CRITICAL | Medium |
| **IP Anonymization** | ❌ Missing | HIGH | Low |
| **Data Retention Policy** | ❌ UnUndefined | HIGH | Low |
| **Event Streamsrams** | ❌ Missing | HIGH | Medium |
| **Login Attempt Tracking** | ❌ Missing | HIGH | High |

---

## NEXT STEPS

### Week 1 (Critical)
1. Implement password policy validator
2. Add account deletion audit trail
3. Create user_consent table
4. Anonymize IPs in AuditLog

### Week 2 (High Priority)
5. Implement GDPR data export endpoint
6. Add login attempt tracking
7. Implement account deletion grace period
8. Document data retention policy

### Week 3 (Medium Priority)
9. Integrate event streaming
10. Add compliance audit endpoints
11. Set up breach notification procedure
12. Implement HaveIBeenPwned check

### Ongoing
- Add integration tests for all new features
- Set up monitoring dashboards
- Conduct security audit (3rd party)
- GDPR compliance review (legal team)

---

## References & Standards

- **GDPR:** Articles 5 (lawfulness), 13-14 (transparency), 15-17 (user rights), 32 (security), 33 (breach notification)
- **CCPA:** Sections 1798.100 (access), 1798.105 (deletion), 1798.120 (sale opt-out)
- **OWASP:** Authentication Cheat Sheet, Password Storage Cheat Sheet
- **Supabase:** Auth best practices, JWT documentation
- **ISO 27001:** Information security management
- **SOC 2:** Type II audit requirements

---

**Status:** Ready for implementation  
**Reviewer:** [Your Name]  
**Last Updated:** April 13, 2026
