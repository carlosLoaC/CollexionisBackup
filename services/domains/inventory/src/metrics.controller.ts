import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('metrics')
@Controller('metrics')
export class MetricsController {
  private startTime = Date.now();

  @Get()
  @ApiOperation({ summary: 'Get service metrics' })
  @ApiResponse({
    status: 200,
    description: 'Service metrics',
    schema: {
      example: {
        uptime: 3600000,
        timestamp: '2024-01-29T12:00:00Z',
        memory: {
          heapUsed: 50000000,
          heapTotal: 100000000,
        },
      },
    },
  })
  metrics() {
    const memUsage = process.memoryUsage();
    return {
      uptime: Date.now() - this.startTime,
      timestamp: new Date().toISOString(),
      memory: {
        heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
        heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
        rss: Math.round(memUsage.rss / 1024 / 1024),
        external: Math.round(memUsage.external / 1024 / 1024),
      },
    };
  }
}
