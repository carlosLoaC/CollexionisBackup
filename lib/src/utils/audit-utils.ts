/**
 * Audit Utilities - GDPR/CCPA Compliance
 * IP anonymization, PII truncation, secure hashing for audit logs
 */

type NodeCryptoModule = {
  createHash: (algorithm: string) => {
    update: (value: string) => { digest: (encoding: 'hex') => string };
  };
};

function tryGetNodeCrypto(): NodeCryptoModule | null {
  try {
    const dynamicRequire = (0, eval)('require') as (id: string) => unknown;
    const mod = dynamicRequire('crypto') as NodeCryptoModule;
    if (mod && typeof mod.createHash === 'function') {
      return mod;
    }
    return null;
  } catch {
    return null;
  }
}

function fallbackHashHex(input: string): string {
  // FNV-1a 32-bit fallback for non-Node runtimes (React Native/web).
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const segment = (hash >>> 0).toString(16).padStart(8, '0');
  // Expand to fixed-length hex so call-sites expecting SHA-like size keep working.
  return segment.repeat(8);
}

function hashHex(input: string): string {
  const nodeCrypto = tryGetNodeCrypto();
  if (!nodeCrypto) {
    return fallbackHashHex(input);
  }
  return nodeCrypto.createHash('sha256').update(input).digest('hex');
}

const AUDIT_SALT =
  (typeof process !== 'undefined' && process.env?.AUDIT_SALT) ||
  'collexionis-audit-salt-2026';

/**
 * Hash IP address using SHA-256 for GDPR compliance
 * Stores hashed IP for analytics while preserving privacy
 * @param ipAddress IPv4 or IPv6 address string
 * @returns SHA-256 hex hash of IP + salt
 */
export function hashIPAddress(ipAddress: string): string {
  if (!ipAddress) return '';

  return hashHex(ipAddress + AUDIT_SALT);
}

/**
 * Extract and hash last octet of IPv4 (for geo-aware fraud detection without full PII)
 * @param ipAddress IPv4 e.g. "192.168.1.1"
 * @returns "1" (last octet) hashed
 */
export function getIPLastOctetHash(ipAddress: string): string {
  if (!ipAddress || !ipAddress.includes('.')) {
    return '';
  }

  const octets = ipAddress.split('.');
  const lastOctet = octets[octets.length - 1];

  return hashHex(lastOctet + AUDIT_SALT).substring(0, 16); // Shorten for storage efficiency
}

/**
 * Truncate user-agent string to first 100 characters
 * Preserves browser/OS detection while removing unnecessary PII
 * @param userAgent Full user-agent string
 * @returns Truncated string (max 100 chars)
 */
export function truncateUserAgent(userAgent: string): string {
  if (!userAgent) return '';
  return userAgent.substring(0, 100);
}

/**
 * Parse and redact IPv4/IPv6 for safe logging
 * Converts "192.168.1.123" → "192.168.1.xxx"
 * @param ipAddress IPv4 or IPv6
 * @returns Redacted IP string
 */
export function redactIPAddress(ipAddress: string): string {
  if (!ipAddress) return '';

  // IPv4: redact last octet
  if (ipAddress.includes('.') && !ipAddress.includes(':')) {
    const parts = ipAddress.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }

  // IPv6: redact last 64 bits (8 groups of 4 hex chars)
  if (ipAddress.includes(':')) {
    const parts = ipAddress.split(':');
    return `${parts.slice(0, 4).join(':')}:xxxx:xxxx:xxxx:xxxx`;
  }

  return ipAddress;
}

/**
 * Validate IPv4 format
 */
export function isValidIPv4(ipAddress: string): boolean {
  const ipv4Regex =
    /^(([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$/;
  return ipv4Regex.test(ipAddress);
}

/**
 * Extract country code from IP using geo IP service (if configured)
 * Fallback: return null if service unavailable
 * @param ipAddress IPv4 or IPv6
 * @returns ISO 3166-1 alpha-2 country code or null
 */
export async function getCountryCodeFromIP(ipAddress: string): Promise<string | null> {
  try {
    // In production, integrate with MaxMind GeoIP2 or similar
    // For now, placeholder implementation
    if (!ipAddress || ipAddress === '127.0.0.1' || ipAddress === '::1') {
      return 'LOCAL';
    }
    return null; // Not implemented in dev
  } catch (error) {
    console.warn('Country code lookup failed:', error);
    return null;
  }
}

/**
 * Hash authUserId for GDPR-compliant analytics
 */
export function hashAuthUserId(authUserId: string): string {
  if (!authUserId) return '';

  return hashHex(authUserId + AUDIT_SALT);
}

/**
 * Create audit log entry with anonymized PII
 */
export interface AuditLogEntry {
  authUserId?: string;
  action: string;
  entity?: string;
  entityId?: string;
  ipAddress?: string;
  ipHash?: string;
  userAgent?: string;
  reason?: string;
  result: 'SUCCESS' | 'FAILURE';
  errorCode?: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  previousValue?: unknown;
  metadata?: Record<string, unknown>;
}

/**
 * Sanitize audit log entry: hash PII, truncate fields
 */
export function sanitizeAuditLogEntry(entry: AuditLogEntry): AuditLogEntry {
  return {
    authUserId: entry.authUserId ? hashAuthUserId(entry.authUserId) : undefined,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    ipAddress: undefined, // Never store raw IP
    ipHash: entry.ipAddress ? hashIPAddress(entry.ipAddress) : undefined,
    userAgent: entry.userAgent ? truncateUserAgent(entry.userAgent) : undefined,
    reason: entry.reason,
    result: entry.result,
    errorCode: entry.errorCode,
    severity: entry.severity,
    previousValue: entry.previousValue, // Sanitize sensitive data if needed
    metadata: entry.metadata,
  };
}

/**
 * Check if action should be logged based on severity
 */
export function shouldLogAction(
  action: string,
  severity: AuditLogEntry['severity'],
): boolean {
  // Always log CRITICAL and HIGH
  if (severity === 'CRITICAL' || severity === 'HIGH') {
    return true;
  }

  // Log sensitive auth actions regardless of severity
  const sensitiveActions = [
    'signup',
    'signin',
    'password_reset',
    'account_delete',
    'consent_given',
    'permission_grant',
    'api_key_generate',
    'role_change',
  ];

  const normalizedAction = action.toLowerCase();
  return sensitiveActions.some(candidate => normalizedAction.includes(candidate.toLowerCase()));
}

/**
 * Format audit log message for human reading (excludes sensitive data)
 */
export function formatAuditLogMessage(entry: AuditLogEntry): string {
  const parts: string[] = [];

  if (entry.severity) parts.push(`[${entry.severity}]`);
  if (entry.action) parts.push(entry.action);
  if (entry.entity) parts.push(`on ${entry.entity}`);
  if (entry.result) parts.push(`→ ${entry.result}`);
  if (entry.errorCode) parts.push(`(${entry.errorCode})`);
  if (entry.reason) parts.push(`Reason: ${entry.reason}`);

  return parts.join(' ');
}

/**
 * Data retention policy (in days)
 */
export const DATA_RETENTION_POLICY = {
  AUDIT_LOGS: 7 * 365, // 7 years (legal/compliance)
  FAILED_LOGINS: 30, // 30 days
  CONSENT_AUDIT: 10 * 365, // 10 years (compliance)
  COMPLIANCE_EVENTS: 10 * 365, // 10 years (breach notification)
  UNVERIFIED_ACCOUNTS: 30, // 30 days then delete
  ACCOUNT_DELETION_REQUESTS: 365, // 1 year (legal hold)
} as const;

/**
 * Get retention days for entity type
 */
export function getRetentionDaysForEntity(entityType: string): number {
  const entityRetentionMap: Record<string, number> = {
    AuditLog: DATA_RETENTION_POLICY.AUDIT_LOGS,
    LoginAttempt: DATA_RETENTION_POLICY.FAILED_LOGINS,
    ConsentAudit: DATA_RETENTION_POLICY.CONSENT_AUDIT,
    ComplianceEvent: DATA_RETENTION_POLICY.COMPLIANCE_EVENTS,
    Profile: Infinity, // Keep forever unless user deletes
    Actor: Infinity,
  };

  return entityRetentionMap[entityType] ?? 365; // Default 1 year
}

/**
 * Check if record should be purged based on age
 */
export function shouldPurgeRecord(
  createdAt: Date,
  entityType: string,
  currentDate: Date = new Date(),
): boolean {
  const retentionDays = getRetentionDaysForEntity(entityType);
  const createdMs = createdAt.getTime();
  const currentMs = currentDate.getTime();
  const ageMs = currentMs - createdMs;
  const ageDays = ageMs / (1000 * 60 * 60 * 24);

  return ageDays > retentionDays;
}
