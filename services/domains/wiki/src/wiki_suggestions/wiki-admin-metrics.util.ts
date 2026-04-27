/**
 * Wiki Admin Security Metrics
 * Provides instrumentation for monitoring admin moderation access control,
 * denial rate tracking, and alert dispatch performance.
 */

export interface WikiAdminMetricsInterface {
  recordDeniedAccess(reason: string, endpoint?: string, actorRole?: string): void;
  recordBurstAlert(sourceIp?: string): void;
  recordAlertDispatchAttempt(success: boolean, durationMs: number): void;
}

/**
 * In-memory metrics collector for wiki admin security operations.
 * Tracks:
 * - wiki_admin_denied_accesses_total: Counter by reason, endpoint, actor_role
 * - wiki_admin_burst_alerts_total: Counter by source_ip
 * - wiki_admin_notification_dispatch_seconds: Histogram for dispatch timing
 */
export class WikiAdminMetricsCollector implements WikiAdminMetricsInterface {
  private deniedAccessCount = new Map<string, number>();
  private burstAlertCount = new Map<string, number>();
  private dispatchDurations: number[] = [];
  private dispatchSuccessCount = 0;
  private dispatchFailureCount = 0;

  recordDeniedAccess(reason: string, endpoint?: string, actorRole?: string): void {
    const normalizedReason = String(reason || 'UNKNOWN').trim();
    const normalizedEndpoint = String(endpoint || 'unknown').trim();
    const normalizedRole = String(actorRole || 'unknown').trim();

    const key = `${normalizedReason}|${normalizedEndpoint}|${normalizedRole}`;
    const current = this.deniedAccessCount.get(key) || 0;
    this.deniedAccessCount.set(key, current + 1);
  }

  recordBurstAlert(sourceIp?: string): void {
    const normalizedSourceIp = String(sourceIp || 'unknown').trim();
    const current = this.burstAlertCount.get(normalizedSourceIp) || 0;
    this.burstAlertCount.set(normalizedSourceIp, current + 1);
  }

  recordAlertDispatchAttempt(success: boolean, durationMs: number): void {
    const normalizedDuration = Math.max(Number(durationMs) || 0, 0);
    this.dispatchDurations.push(normalizedDuration);
    if (success) {
      this.dispatchSuccessCount += 1;
    } else {
      this.dispatchFailureCount += 1;
    }

    // Keep only last 1000 measurements to avoid unbounded memory growth
    if (this.dispatchDurations.length > 1000) {
      this.dispatchDurations = this.dispatchDurations.slice(-1000);
    }
  }

  /**
   * Export metrics in Prometheus format
   */
  exportMetrics(): string {
    const lines: string[] = [
      '# HELP wiki_admin_denied_accesses_total Total number of denied admin access attempts',
      '# TYPE wiki_admin_denied_accesses_total counter',
    ];

    for (const [key, count] of this.deniedAccessCount.entries()) {
      const [reason, endpoint, role] = key.split('|');
      lines.push(
        `wiki_admin_denied_accesses_total{reason="${reason}",endpoint="${endpoint}",actor_role="${role}"} ${count}`,
      );
    }

    lines.push('# HELP wiki_admin_burst_alerts_total Total number of burst security alerts emitted');
    lines.push('# TYPE wiki_admin_burst_alerts_total counter');

    for (const [sourceIp, count] of this.burstAlertCount.entries()) {
      lines.push(`wiki_admin_burst_alerts_total{source_ip="${sourceIp}"} ${count}`);
    }

    lines.push('# HELP wiki_admin_notification_dispatch_seconds Alert notification dispatch duration');
    lines.push('# TYPE wiki_admin_notification_dispatch_seconds histogram');

    const successRate = this.dispatchSuccessCount + this.dispatchFailureCount > 0
      ? (this.dispatchSuccessCount / (this.dispatchSuccessCount + this.dispatchFailureCount)) * 100
      : 0;

    const avgDuration = this.dispatchDurations.length > 0
      ? this.dispatchDurations.reduce((a, b) => a + b, 0) / this.dispatchDurations.length
      : 0;

    const sorted = [...this.dispatchDurations].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;

    lines.push(`wiki_admin_notification_dispatch_seconds_count ${this.dispatchDurations.length}}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_sum ${this.dispatchDurations.reduce((a, b) => a + b, 0)}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_bucket{le="10"} ${this.dispatchDurations.filter((d) => d <= 10).length}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_bucket{le="50"} ${this.dispatchDurations.filter((d) => d <= 50).length}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_bucket{le="100"} ${this.dispatchDurations.filter((d) => d <= 100).length}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_bucket{le="500"} ${this.dispatchDurations.filter((d) => d <= 500).length}`);
    lines.push(`wiki_admin_notification_dispatch_seconds_bucket{le="+Inf"} ${this.dispatchDurations.length}`);

    lines.push('# HELP wiki_admin_notification_dispatch_success_rate Alert dispatch success rate');
    lines.push('# TYPE wiki_admin_notification_dispatch_success_rate gauge');
    lines.push(`wiki_admin_notification_dispatch_success_rate ${successRate}`);

    lines.push('# HELP wiki_admin_notification_dispatch_avg_duration_ms Average alert dispatch duration (ms)');
    lines.push('# TYPE wiki_admin_notification_dispatch_avg_duration_ms gauge');
    lines.push(`wiki_admin_notification_dispatch_avg_duration_ms ${Math.round(avgDuration)}`);

    lines.push('# HELP wiki_admin_notification_dispatch_p50_ms 50th percentile dispatch duration (ms)');
    lines.push('# TYPE wiki_admin_notification_dispatch_p50_ms gauge');
    lines.push(`wiki_admin_notification_dispatch_p50_ms ${p50}`);

    lines.push('# HELP wiki_admin_notification_dispatch_p95_ms 95th percentile dispatch duration (ms)');
    lines.push('# TYPE wiki_admin_notification_dispatch_p95_ms gauge');
    lines.push(`wiki_admin_notification_dispatch_p95_ms ${p95}`);

    lines.push('# HELP wiki_admin_notification_dispatch_p99_ms 99th percentile dispatch duration (ms)');
    lines.push('# TYPE wiki_admin_notification_dispatch_p99_ms gauge');
    lines.push(`wiki_admin_notification_dispatch_p99_ms ${p99}`);

    return lines.join('\n');
  }

  /**
   * Get summary statistics (useful for debugging/monitoring)
   */
  getSummary(): {
    denialsByReason: Record<string, number>;
    alertsBySourceIp: Record<string, number>;
    dispatchMetrics: {
      totalAttempts: number;
      successCount: number;
      failureCount: number;
      successRate: number;
      avgDurationMs: number;
      p50DurationMs: number;
      p95DurationMs: number;
      p99DurationMs: number;
    };
  } {
    const denialsByReason: Record<string, number> = {};
    for (const [key, count] of this.deniedAccessCount.entries()) {
      const reason = key.split('|')[0];
      denialsByReason[reason] = (denialsByReason[reason] || 0) + count;
    }

    const alertsBySourceIp: Record<string, number> = {};
    for (const [sourceIp, count] of this.burstAlertCount.entries()) {
      alertsBySourceIp[sourceIp] = count;
    }

    const totalAttempts = this.dispatchSuccessCount + this.dispatchFailureCount;
    const successRate = totalAttempts > 0 ? (this.dispatchSuccessCount / totalAttempts) * 100 : 0;
    const avgDurationMs = this.dispatchDurations.length > 0
      ? this.dispatchDurations.reduce((a, b) => a + b, 0) / this.dispatchDurations.length
      : 0;

    const sorted = [...this.dispatchDurations].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;

    return {
      denialsByReason,
      alertsBySourceIp,
      dispatchMetrics: {
        totalAttempts,
        successCount: this.dispatchSuccessCount,
        failureCount: this.dispatchFailureCount,
        successRate,
        avgDurationMs: Math.round(avgDurationMs),
        p50DurationMs: p50,
        p95DurationMs: p95,
        p99DurationMs: p99,
      },
    };
  }

  /**
   * Reset all metrics (useful for testing)
   */
  reset(): void {
    this.deniedAccessCount.clear();
    this.burstAlertCount.clear();
    this.dispatchDurations = [];
    this.dispatchSuccessCount = 0;
    this.dispatchFailureCount = 0;
  }
}

// Global singleton instance
export const wikiAdminMetrics = new WikiAdminMetricsCollector();
