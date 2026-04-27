import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP social_uptime_seconds Social service uptime in seconds
# TYPE social_uptime_seconds counter
social_uptime_seconds ${process.uptime()}

# HELP social_memory_usage_bytes Social service memory usage in bytes
# TYPE social_memory_usage_bytes gauge
social_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP social_memory_total_bytes Social service total memory in bytes
# TYPE social_memory_total_bytes gauge
social_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
