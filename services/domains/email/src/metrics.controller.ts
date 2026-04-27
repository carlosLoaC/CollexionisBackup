
/* eslint-disable no-unused-vars */

import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { MetricsService } from './metrics.service';

@ApiTags('Metrics')
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  /**
   * GET /metrics
   * Prometheus metrics endpoint
   */
  @Get()
  @ApiOperation({
    summary: 'Prometheus metrics',
    description: 'Returns metrics in Prometheus format for monitoring and alerting',
  })
  @ApiResponse({
    status: 200,
    description: 'Prometheus metrics in text format',
    schema: { type: 'string' },
  })
  getPrometheusMetrics(@Res() res: Response): void {
    const metrics = this.metricsService.getPrometheusMetrics();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(metrics);
  }

  /**
   * GET /metrics/json
   * JSON metrics endpoint for easier consumption
   */
  @Get('json')
  @ApiOperation({
    summary: 'Metrics in JSON format',
    description: 'Returns application metrics in JSON format',
  })
  @ApiResponse({
    status: 200,
    description: 'Application metrics',
    schema: {
      type: 'object',
      properties: {
        uptime_seconds: { type: 'number' },
        emails_sent_total: { type: 'number' },
        emails_failed_total: { type: 'number' },
        emails_success_rate_percent: { type: 'number' },
        requests_total: { type: 'number' },
        requests_errors_total: { type: 'number' },
        requests_success_rate_percent: { type: 'number' },
        timestamp: { type: 'string' },
      },
    },
  })
  getJsonMetrics() {

    return this.metricsService.getMetrics();
  }
}
