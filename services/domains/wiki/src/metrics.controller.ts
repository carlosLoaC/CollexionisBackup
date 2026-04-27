import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP wiki_uptime_seconds Wiki service uptime in seconds
# TYPE wiki_uptime_seconds counter
wiki_uptime_seconds ${process.uptime()}

# HELP wiki_memory_usage_bytes Wiki service memory usage in bytes
# TYPE wiki_memory_usage_bytes gauge
wiki_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP wiki_memory_total_bytes Wiki service total memory in bytes
# TYPE wiki_memory_total_bytes gauge
wiki_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
