import { WikiAdminMetricsCollector } from '../../src/wiki_suggestions/wiki-admin-metrics.util';

describe('WikiAdminMetricsCollector', () => {
  let metrics: WikiAdminMetricsCollector;

  beforeEach(() => {
    metrics = new WikiAdminMetricsCollector();
  });

  it('records denied accesses, burst alerts and dispatch attempts', () => {
    metrics.recordDeniedAccess('INVALID_ACTOR', '/wiki/admin', 'collector');
    metrics.recordDeniedAccess('INVALID_ACTOR', '/wiki/admin', 'collector');
    metrics.recordBurstAlert('10.0.0.1');
    metrics.recordAlertDispatchAttempt(true, 42);
    metrics.recordAlertDispatchAttempt(false, 100);

    const summary = metrics.getSummary();

    expect(summary.denialsByReason.INVALID_ACTOR).toBe(2);
    expect(summary.alertsBySourceIp['10.0.0.1']).toBe(1);
    expect(summary.dispatchMetrics.totalAttempts).toBe(2);
    expect(summary.dispatchMetrics.successCount).toBe(1);
    expect(summary.dispatchMetrics.failureCount).toBe(1);
  });

  it('exports prometheus metrics content', () => {
    metrics.recordDeniedAccess('ACTOR_NOT_PRIVILEGED', '/wiki/admin/suggestions', 'collector');
    metrics.recordBurstAlert('127.0.0.1');
    metrics.recordAlertDispatchAttempt(true, 12);

    const exported = metrics.exportMetrics();

    expect(exported).toContain('wiki_admin_denied_accesses_total');
    expect(exported).toContain('wiki_admin_burst_alerts_total');
    expect(exported).toContain('wiki_admin_notification_dispatch_seconds_count');
    expect(exported).toContain('wiki_admin_notification_dispatch_success_rate');
  });

  it('keeps only recent dispatch measurements and can reset state', () => {
    for (let i = 0; i < 1015; i += 1) {
      metrics.recordAlertDispatchAttempt(i % 2 === 0, i);
    }

    const summaryBeforeReset = metrics.getSummary();
    expect(summaryBeforeReset.dispatchMetrics.totalAttempts).toBe(1015);

    metrics.reset();

    const summaryAfterReset = metrics.getSummary();
    expect(summaryAfterReset.dispatchMetrics.totalAttempts).toBe(0);
    expect(summaryAfterReset.denialsByReason).toEqual({});
    expect(summaryAfterReset.alertsBySourceIp).toEqual({});
  });
});
