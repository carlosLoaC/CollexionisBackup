import { MetricsService } from '../src/metrics.service';

describe('MetricsService', () => {
  it('tracks counters and computes rates', () => {
    const service = new MetricsService();

    service.recordRequest();
    service.recordRequest();
    service.recordError();
    service.recordEmailSent();
    service.recordEmailFailed();

    const metrics = service.getMetrics();

    expect(metrics.requests_total).toBe(2);
    expect(metrics.requests_errors_total).toBe(1);
    expect(metrics.requests_success_rate_percent).toBe(50);
    expect(metrics.emails_sent_total).toBe(1);
    expect(metrics.emails_failed_total).toBe(1);
    expect(metrics.emails_success_rate_percent).toBe(50);
    expect(typeof metrics.timestamp).toBe('string');
  });

  it('returns prometheus exposition format', () => {
    const service = new MetricsService();
    service.recordRequest();
    service.recordEmailSent();

    const text = service.getPrometheusMetrics();

    expect(text).toContain('# HELP email_service_uptime_seconds');
    expect(text).toContain('email_service_requests_total 1');
    expect(text).toContain('email_service_emails_sent_total 1');
  });
});
