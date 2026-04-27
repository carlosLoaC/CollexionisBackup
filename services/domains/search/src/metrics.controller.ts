import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP search_uptime_seconds Search service uptime in seconds
# TYPE search_uptime_seconds counter
search_uptime_seconds ${process.uptime()}

# HELP search_memory_usage_bytes Search service memory usage in bytes
# TYPE search_memory_usage_bytes gauge
search_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP search_memory_total_bytes Search service total memory in bytes
# TYPE search_memory_total_bytes gauge
search_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
