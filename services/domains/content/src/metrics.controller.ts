import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP content_uptime_seconds Content service uptime in seconds
# TYPE content_uptime_seconds counter
content_uptime_seconds ${process.uptime()}

# HELP content_memory_usage_bytes Content service memory usage in bytes
# TYPE content_memory_usage_bytes gauge
content_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP content_memory_total_bytes Content service total memory in bytes
# TYPE content_memory_total_bytes gauge
content_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
