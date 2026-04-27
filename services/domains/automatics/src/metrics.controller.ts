import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP automatics_uptime_seconds Automatics service uptime in seconds
# TYPE automatics_uptime_seconds counter
automatics_uptime_seconds ${process.uptime()}

# HELP automatics_memory_usage_bytes Automatics service memory usage in bytes
# TYPE automatics_memory_usage_bytes gauge
automatics_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP automatics_memory_total_bytes Automatics service total memory in bytes
# TYPE automatics_memory_total_bytes gauge
automatics_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return metrics;
  }
}
