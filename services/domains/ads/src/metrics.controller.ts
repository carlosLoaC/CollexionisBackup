import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AdsService } from './ads.service';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly adsService: AdsService) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const stats = this.adsService.getRuntimeCounters();

    const metrics = `
# HELP ads_uptime_seconds Ads service uptime in seconds
# TYPE ads_uptime_seconds counter
ads_uptime_seconds ${process.uptime()}

# HELP ads_memory_usage_bytes Ads service memory usage in bytes
# TYPE ads_memory_usage_bytes gauge
ads_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP ads_memory_total_bytes Ads service total memory in bytes
# TYPE ads_memory_total_bytes gauge
ads_memory_total_bytes ${process.memoryUsage().heapTotal}

# HELP ads_impressions_total Total ad impressions tracked in runtime
# TYPE ads_impressions_total counter
ads_impressions_total ${stats.impressions}

# HELP ads_clicks_total Total ad clicks tracked in runtime
# TYPE ads_clicks_total counter
ads_clicks_total ${stats.clicks}

# HELP ads_conversions_total Total ad conversions tracked in runtime
# TYPE ads_conversions_total counter
ads_conversions_total ${stats.conversions}

# HELP ads_ctr_ratio Runtime click-through rate ratio
# TYPE ads_ctr_ratio gauge
ads_ctr_ratio ${stats.ctr}
    `.trim();

    return metrics;
  }
}
