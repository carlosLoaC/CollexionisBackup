/**
 * Compliance & Audit Types
 * Shared TypeScript interfaces for all compliance dashboards
 */

/**
 * GDPR/CCPA/LGPD Audit Log Entry
 * Immutable record of sensitive system actions
 */
export interface AuditLogEntry {
  id: string;
  authUserId?: string;
  action: string; // login_success, signup, consent_given, account_deleted, etc
  entity: string; // User, LoginAttempt, ConsentRecord, etc
  entityId: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  reason: string; // Human-readable reason
  result: 'SUCCESS' | 'FAILURE';
  errorCode?: string;
  ipHash: string; // SHA-256 hashed IP (never raw)
  userAgent?: string; // Truncated to 100 chars
  metadata?: Record<string, unknown>;
  createdAt: string; // ISO-8601
  previousValue?: Record<string, unknown>; // For update audits
}

/**
 * User Consent Record
 * GDPR Art. 7 - Evidence of affirmative consent
 */
export interface ConsentRecord {
  id: string;
  authUserId: string;
  consentType: 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';
  version: number; // Policy version at time of consent
  given: boolean;
  givenAt: string; // ISO-8601 when consent was given
  revokedAt?: string; // ISO-8601 when consent was revoked (if applicable)
  ipHash: string; // SHA-256 hashed IP
  userAgent: string; // Truncated user agent
}

/**
 * Consent Audit Trail
 * Immutable record of all consent changes
 * Evidence for regulatory compliance
 */
export interface ConsentAuditEntry {
  id: string;
  userConsentId: string;
  action: 'GIVEN' | 'REVOKED';
  timestamp: string; // ISO-8601
  ipHash: string;
  metadata?: Record<string, unknown>;
}

/**
 * Login Attempt Record
 * For fraud detection, brute-force prevention
 */
export interface LoginAttempt {
  id: string;
  email: string;
  authUserId?: string; // Null if still authenticating
  ipHash: string; // SHA-256 hashed
  success: boolean;
  failureReason?: string; // Invalid credentials, Account locked, IP banned, etc
  attemptedAt: string; // ISO-8601
}

/**
 * Fraud Alert
 * Detected suspicious login patterns
 */
export interface FraudAlert {
  id: string;
  type: 'USER_LOCKOUT' | 'IP_BAN' | 'SUSPICIOUS_PATTERN' | 'BREACH_DETECTED';
  email?: string;
  authUserId?: string;
  ipHashPrefix: string; // First 16 chars of hashed IP
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  message: string; // Human-readable alert
  detectedAt: string; // ISO-8601
  resolved: boolean;
  metadata?: Record<string, unknown>;
}

/**
 * Account Deletion Request
 * GDPR Art. 17 - Right to be Forgotten
 * Implements 30-day grace period
 */
export interface DeletionRequest {
  id: string;
  authUserId: string;
  actorId: string;
  requestedAt: string; // ISO-8601
  requestedBy: 'self' | 'user'; // Who initiated deletion
  status: 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  gracePeriodEnd: string; // ISO-8601 (requestedAt + 30 days)
  deletedAt?: string; // ISO-8601 when actually deleted
  deletionReason?: string;
  verificationCodeForCancel?: string; // One-time code to restore account
  canCancel: boolean; // true if within grace period
  daysRemaining: number; // Days before permanent deletion
  preservedData?: Record<string, unknown>; // Data kept for 7 years (audit)
}

/**
 * Compliance Event
 * Breach notifications, DSAR requests, etc
 */
export interface ComplianceEvent {
  id: string;
  eventType: 'BREACH_NOTIFICATION' | 'DATA_EXPORT_REQUEST' | 'DELETION_REQUEST' | 'CONSENT_AUDIT';
  authUserId?: string;
  actorId?: string;
  requestTimestamp: string; // ISO-8601
  completionTimestamp?: string; // ISO-8601
  status: 'SUBMITTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ESCALATED';
  requestMetadata?: Record<string, unknown>;
  responseMetadata?: Record<string, unknown>;
  dueDate?: string; // For breach notifications (72-hour GDPR deadline)
}

/**
 * GDPR Data Export
 * Complete user data for Art. 15 DSAR compliance
 */
export interface GDPRDataExport {
  _metadata: {
    exportedAt: string; // ISO-8601
    requestedAt: string;
    dataOwnerType: 'INDIVIDUAL' | 'ORGANIZATION';
  };
  authentication: {
    authUserId: string;
    createdAt: string;
    lastLoginAt?: string;
  };
  profile: {
    id: string;
    username?: string;
    displayName?: string;
    email: string;
    countryCode?: string;
    city?: string;
    locale?: string;
    timezone?: string;
  };
  actor: {
    id: string;
    type: string;
    role?: string;
    status: string;
    createdAt: string;
  };
  consents: Array<{
    type: string;
    accepted: boolean;
    acceptedAt?: string;
    revokedAt?: string;
    version: number;
  }>;
  consentAuditTrail: ConsentAuditEntry[];
  auditLogs: AuditLogEntry[];
  inventory?: {
    collectionsCount: number;
    itemsCount: number;
  };
  social?: {
    followersCount: number;
    followingCount: number;
  };
}

/**
 * Compliance Dashboard Metrics
 * Summary statistics for system overview
 */
export interface ComplianceMetrics {
  lastAuditLogCount: number; // Events in last 24 hours
  criticalAlerts: number;
  pendingDeletions: number;
  nonConsentedUsers: number;
  failedLogins24h: number;
  dataExportRequestsPending: number;
}

/**
 * Consent Statistics
 */
export interface ConsentStats {
  totalUsers: number;
  fullyConsented: number;
  partiallyConsented: number;
  nonConsented: number;
}

/**
 * Login Statistics
 */
export interface LoginStats {
  totalLoginAttempts: number;
  successRate: number; // Percentage 0-100
  failedAttempts: number;
  activeAlerts: number;
  lockedAccounts: number;
  bannedIPs: number;
}

/**
 * Deletion Request Statistics
 */
export interface DeletionStats {
  totalRequests: number;
  pending: number;
  scheduled: number;
  completed: number;
  failed: number;
  cancelled: number;
}

/**
 * Compliance Report
 * For regulatory submissions and audits
 */
export interface ComplianceReport {
  reportId: string;
  generatedAt: string; // ISO-8601
  framework: 'GDPR' | 'CCPA' | 'LGPD';
  period: {
    from: string;
    to: string;
  };
  metrics: {
    totalUsers: number;
    dataExportsRequested: number;
    deletionRequests: number;
    breachNotifications: number;
    auditLogEntries: number;
    criticalIncidents: number;
  };
  incidents: Array<{
    type: string;
    severity: string;
    date: string;
    description: string;
  }>;
  compliance: {
    consentTracking: boolean;
    dataExportCapability: boolean;
    deletionProcess: boolean;
    breachNotification: boolean;
    auditTrail: boolean;
    dataMinimization: boolean;
    piiProtection: boolean;
  };
}

/**
 * Request Query Parameters
 */
export interface AuditLogFilters {
  severity?: string;
  action?: string;
  entity?: string;
  dateRange?: { from: string; to: string };
  limit?: number;
  offset?: number;
}

export interface DeletionRequestFilters {
  status?: string;
  dateRange?: { from: string; to: string };
  limit?: number;
  offset?: number;
}

export interface LoginAttemptFilters {
  email?: string;
  ipHash?: string;
  success?: boolean;
  dateRange?: { from: string; to: string };
  limit?: number;
  offset?: number;
}
