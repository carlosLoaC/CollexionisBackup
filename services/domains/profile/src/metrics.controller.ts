import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP profile_uptime_seconds Profile service uptime in seconds
# TYPE profile_uptime_seconds counter
profile_uptime_seconds ${process.uptime()}

# HELP profile_memory_usage_bytes Profile service memory usage in bytes
# TYPE profile_memory_usage_bytes gauge
profile_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP profile_memory_total_bytes Profile service total memory in bytes
# TYPE profile_memory_total_bytes gauge
profile_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
