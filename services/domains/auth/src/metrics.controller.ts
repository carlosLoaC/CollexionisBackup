import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AuthMetricsResponseSchema } from '@collexionis/lib';
import { enforceContract } from './contracts/auth-contract.enforcer';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  @Header('Content-Type', 'text/plain')
  getMetrics() {
    const metrics = `
# HELP auth_uptime_seconds Auth service uptime in seconds
# TYPE auth_uptime_seconds counter
auth_uptime_seconds ${process.uptime()}

# HELP auth_memory_usage_bytes Auth service memory usage in bytes
# TYPE auth_memory_usage_bytes gauge
auth_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP auth_memory_total_bytes Auth service total memory in bytes
# TYPE auth_memory_total_bytes gauge
auth_memory_total_bytes ${process.memoryUsage().heapTotal}
    `.trim();

    return enforceContract(AuthMetricsResponseSchema, metrics, 'auth.metrics.get.response');
  }
}
