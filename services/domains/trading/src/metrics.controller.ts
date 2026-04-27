
import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
	@Get()
	@Header('Content-Type', 'text/plain')
	getMetrics() {
		const metrics = `
# HELP trading_uptime_seconds Trading service uptime in seconds
# TYPE trading_uptime_seconds counter
trading_uptime_seconds ${process.uptime()}

# HELP trading_memory_usage_bytes Trading service memory usage in bytes
# TYPE trading_memory_usage_bytes gauge
trading_memory_usage_bytes ${process.memoryUsage().heapUsed}

# HELP trading_memory_total_bytes Trading service total memory in bytes
# TYPE trading_memory_total_bytes gauge
trading_memory_total_bytes ${process.memoryUsage().heapTotal}
		`.trim();

		return metrics;
	}
}
