import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { BillingService } from './billing.service';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly billingService: BillingService) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const stats = this.billingService.getRuntimeCounters();

    const metrics = `
# HELP billing_uptime_seconds Billing service uptime in seconds
# TYPE billing_uptime_seconds counter
billing_uptime_seconds ${process.uptime()}

# HELP billing_memory_usage_bytes Billing service memory usage in bytes
# TYPE billing_memory_usage_bytes gauge
billing_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP billing_memory_total_bytes Billing service total memory in bytes
# TYPE billing_memory_total_bytes gauge
billing_memory_total_bytes ${process.memoryUsage().heapTotal}

# HELP billing_quotes_total Total quote computations processed
# TYPE billing_quotes_total counter
billing_quotes_total ${stats.quotes}

# HELP billing_commission_estimates_total Total internal commission estimates processed
# TYPE billing_commission_estimates_total counter
billing_commission_estimates_total ${stats.commissionEstimates}

# HELP billing_last_quote_net_margin_usd Last quote projected net margin in USD
# TYPE billing_last_quote_net_margin_usd gauge
billing_last_quote_net_margin_usd ${stats.lastQuoteNetMarginUsd}
    `.trim();

    return metrics;
  }
}
