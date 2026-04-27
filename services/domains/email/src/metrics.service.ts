import { Injectable } from '@nestjs/common';

/**
 * Servicio de métricas usando estructura simple (sin dependencias externas)
 * Compatible con Prometheus scraping
 */
@Injectable()
export class MetricsService {
  private emailsSent = 0;
  private emailsFailed = 0;
  private requestsTotal = 0;
  private requestsErrors = 0;
  private startTime = Date.now();

  recordEmailSent(): void {
    this.emailsSent++;
  }

  recordEmailFailed(): void {
    this.emailsFailed++;
  }

  recordRequest(): void {
    this.requestsTotal++;
  }

  recordError(): void {
    this.requestsErrors++;
  }

  getMetrics() {
    const uptime = (Date.now() - this.startTime) / 1000;
    const successRate =
      this.emailsSent + this.emailsFailed > 0
        ? (this.emailsSent / (this.emailsSent + this.emailsFailed)) * 100
        : 0;

    return {
      uptime_seconds: Math.floor(uptime),
      emails_sent_total: this.emailsSent,
      emails_failed_total: this.emailsFailed,
      emails_success_rate_percent: parseFloat(successRate.toFixed(2)),
      requests_total: this.requestsTotal,
      requests_errors_total: this.requestsErrors,
      requests_success_rate_percent:
        this.requestsTotal > 0
          ? parseFloat(
            (((this.requestsTotal - this.requestsErrors) / this.requestsTotal) * 100).toFixed(2),
          )
          : 100,
      timestamp: new Date().toISOString(),
    };
  }

  getPrometheusMetrics(): string {
    const uptime = (Date.now() - this.startTime) / 1000;
    return `# HELP email_service_uptime_seconds Uptime of the email service in seconds
# TYPE email_service_uptime_seconds gauge
email_service_uptime_seconds ${uptime}

# HELP email_service_emails_sent_total Total emails sent
# TYPE email_service_emails_sent_total counter
email_service_emails_sent_total ${this.emailsSent}

# HELP email_service_emails_failed_total Total emails failed
# TYPE email_service_emails_failed_total counter
email_service_emails_failed_total ${this.emailsFailed}

# HELP email_service_requests_total Total requests
# TYPE email_service_requests_total counter
email_service_requests_total ${this.requestsTotal}

# HELP email_service_requests_errors_total Total request errors
# TYPE email_service_requests_errors_total counter
email_service_requests_errors_total ${this.requestsErrors}
`;
  }
}
