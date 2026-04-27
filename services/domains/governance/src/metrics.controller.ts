import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('metrics')
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Prometheus metrics endpoint' })
  metrics(): string {
    const uptime = process.uptime();
    const mem = process.memoryUsage();
    return [
      `# HELP service_uptime_seconds Seconds since process start`,
      `# TYPE service_uptime_seconds gauge`,
      `service_uptime_seconds{service="governance"} ${uptime.toFixed(2)}`,
      `# HELP nodejs_heap_used_bytes Node.js heap used`,
      `# TYPE nodejs_heap_used_bytes gauge`,
      `nodejs_heap_used_bytes{service="governance"} ${mem.heapUsed}`,
    ].join('\n');
  }
}
