import { Controller, Get } from '@nestjs/common';

@Controller()
export class MetricsController {
  @Get('metrics')
  metrics() {
    return {
      service: 'storage',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };
  }
}
