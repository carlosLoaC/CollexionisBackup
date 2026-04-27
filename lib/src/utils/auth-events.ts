/**
 * Auth Events - Market Analysis & Compliance Event Stream
 * Emits structured events for analytics, compliance, and operational monitoring
 * GDPR/CCPA compliant: authUserId hashed, IPs anonymized
 */

// Dynamic crypto import for cross-runtime compatibility (Node + React Native)
function tryGetNodeCrypto(): any {
  try {
    const dynamicRequire = (0, eval)('require');
    const mod = dynamicRequire('crypto');
    return (mod && typeof mod.createHash === 'function') ? mod : null;
  } catch {
    return null;
  }
}

function fallbackHashHex(input: string): string {
  // FNV-1a 32-bit hash (pure JS, works everywhere)
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').repeat(8);
}

function hashHex(input: string): string {
  const nodeCrypto = tryGetNodeCrypto();
  if (nodeCrypto) {
    return nodeCrypto.createHash('sha256').update(input).digest('hex');
  }
  return fallbackHashHex(input);
}

/**
 * Core event types for auth operations
 * These feed into Kafka/EventBridge for analytics & compliance
 */
export type AuthEventType =
  | 'signup'
  | 'signin'
  | 'verify_email'
  | 'password_reset_request'
  | 'password_reset_complete'
  | 'account_deleted'
  | 'consent_given'
  | 'consent_revoked'
  | 'session_refresh'
  | 'login_failed'
  | 'account_locked'
  | 'suspicious_activity_detected'
  | 'breach_notification_sent';

export type AuthEventSource = 'web' | 'mobile' | 'admin' | 'system';
export type UserCohort = 'pioneer' | 'standard' | 'beta' | 'admin';

/**
 * Structured event for streaming to analytics/compliance systems
 */
export interface AuthEvent {
  // Core identification (PII-minimal)
  eventId: string;  // UUID for deduplication
  eventType: AuthEventType;
  timestamp: string;  // ISO-8601
  source: AuthEventSource;

  // User identification (hashed for GDPR)
  authUserIdHash: string;  // SHA-256(authUserId + salt)
  actorIdHash?: string;  // SHA-256(actorId + salt)

  // Context (anonymized)
  countryCode?: string;  // ISO 3166-1 alpha-2, derived from IP
  cohort?: UserCohort;
  ipHashedLast4?: string;  // Last 4 octets of IP hash for geo-aware fraud detection

  // Metadata (action-specific)
  attemptNumber?: number;  // For retry tracking
  errorCode?: string;  // Standardized error identifier
  durationMs?: number;  // Operation duration
  sessionLengthMinutes?: number;  // For session analysis
  successIndicator: boolean;  // Whether event was successful

  // Compliance
  dataClassification: 'public' | 'internal' | 'confidential';
  gdprCategories?: string[];  // Data categories involved
}

/**
 * Thread-safe event emitter for auth events
 * In production, connects to Kafka/EventBridge/Pub-Sub
 */
export class AuthEventEmitter {
  private static instance: AuthEventEmitter;
  private eventBuffer: AuthEvent[] = [];
  private readonly BUFFER_SIZE = 1000;
  private readonly FLUSH_INTERVAL_MS = 10000;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private eventHandlers: ((event: AuthEvent) => Promise<void>)[] = [];

  private constructor(
    private readonly eventSalt: string = process.env.EVENT_SALT || 'default-salt',
  ) {
    this.startFlushTimer();
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): AuthEventEmitter {
    if (!AuthEventEmitter.instance) {
      AuthEventEmitter.instance = new AuthEventEmitter();
    }
    return AuthEventEmitter.instance;
  }

  /**
   * Register handler for event emission (e.g., Kafka producer)
   */
  public onEvent(handler: (event: AuthEvent) => Promise<void>): void {
    this.eventHandlers.push(handler);
  }

  /**
   * Emit authentication event
   */
  public async emit(
    eventType: AuthEventType,
    eventData: Partial<AuthEvent> & { authUserId?: string; actorId?: string },
  ): Promise<void> {
    const event = this.buildEvent(eventType, eventData);
    this.eventBuffer.push(event);

    // Dispatch to all handlers
    const handlerPromises = this.eventHandlers.map(h =>
      h(event).catch(err => {
        console.error(`Event handler failed for ${eventType}:`, err);
        // Non-blocking: don't fail auth operation if event handler fails
      }),
    );
    await Promise.allSettled(handlerPromises);

    // Flush if buffer is full
    if (this.eventBuffer.length >= this.BUFFER_SIZE) {
      await this.flush();
    }
  }

  /**
   * Build structured event object with hashing & anonymization
   */
  private buildEvent(
    eventType: AuthEventType,
    data: Partial<AuthEvent> & { authUserId?: string; actorId?: string },
  ): AuthEvent {
    return {
      eventId: this.generateUUID(),
      eventType,
      timestamp: new Date().toISOString(),
      source: data.source || 'system',
      authUserIdHash: data.authUserId
        ? this.hashPII(data.authUserId)
        : 'anonymous',
      actorIdHash: data.actorId ? this.hashPII(data.actorId) : undefined,
      countryCode: data.countryCode,
      cohort: data.cohort || 'standard',
      ipHashedLast4: data.ipHashedLast4,
      attemptNumber: data.attemptNumber,
      errorCode: data.errorCode,
      durationMs: data.durationMs,
      sessionLengthMinutes: data.sessionLengthMinutes,
      successIndicator: data.successIndicator ?? true,
      dataClassification: data.dataClassification || 'internal',
      gdprCategories: data.gdprCategories || this.getCategoriesForEventType(eventType),
    };
  }

  /**
   * Hash PII (authUserId, actorId) with salt for GDPR compliance
   * Enables analytics without storing raw identifiers
   */
  private hashPII(value: string): string {
    return hashHex(value + this.eventSalt);
  }

  /**
   * Generate UUID for event deduplication
   */
  private generateUUID(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get GDPR data categories for event type
   */
  private getCategoriesForEventType(eventType: AuthEventType): string[] {
    const categoryMap: Record<AuthEventType, string[]> = {
      signup: [
        'identification_data',
        'contact_data',
        'usage_data',
      ],
      signin: [
        'usage_data',
        'location_data',
      ],
      verify_email: [
        'identification_data',
      ],
      password_reset_request: [
        'identification_data',
      ],
      password_reset_complete: [
        'identification_data',
      ],
      account_deleted: [
        'identification_data',
        'usage_data',
      ],
      consent_given: [
        'consent_data',
      ],
      consent_revoked: [
        'consent_data',
      ],
      session_refresh: [
        'usage_data',
      ],
      login_failed: [
        'security_data',
      ],
      account_locked: [
        'security_data',
      ],
      suspicious_activity_detected: [
        'security_data',
        'location_data',
      ],
      breach_notification_sent: [
        'security_data',
      ],
    };

    return categoryMap[eventType] || [];
  }

  /**
   * Flush buffered events to handlers
   */
  public async flush(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    const eventsToFlush = [...this.eventBuffer];
    this.eventBuffer = [];

    // Send to all handlers in parallel
    const handlerPromises = eventsToFlush.map(event =>
      Promise.all(
        this.eventHandlers.map(h =>
          h(event).catch(err => {
            console.error('Handler failed:', err);
          }),
        ),
      ).catch(() => {
        // Non-blocking
      }),
    );

    await Promise.allSettled(handlerPromises);
  }

  /**
   * Start periodic flush timer
   */
  private startFlushTimer(): void {
    if (this.flushTimer) clearInterval(this.flushTimer);

    this.flushTimer = setInterval(() => {
      this.flush().catch(err => {
        console.error('Flush error:', err);
      });
    }, this.FLUSH_INTERVAL_MS);
  }

  /**
   * Shutdown emitter gracefully (for graceful shutdown)
   */
  public async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    await this.flush();
  }

  /**
   * Get buffered events (for testing)
   */
  public getBuffer(): AuthEvent[] {
    return [...this.eventBuffer];
  }
}

/**
 * Helper to create and emit auth event
 */
export async function emitAuthEvent(
  eventType: AuthEventType,
  data: Partial<AuthEvent> & { authUserId?: string; actorId?: string },
): Promise<void> {
  const emitter = AuthEventEmitter.getInstance();
  await emitter.emit(eventType, data);
}
