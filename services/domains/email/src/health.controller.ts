import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  /**
   * GET /health
   * Basic health check (kept for backward compatibility)
   */
  @Get()
  @ApiOperation({
    summary: 'Health check',
    description: 'Returns service health status (backward compatible)',
  })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /**
   * GET /health/live
   * Kubernetes liveness probe - is the service running?
   */
  @Get('live')
  @ApiOperation({
    summary: 'Liveness probe',
    description: 'Used by Kubernetes/cloud platforms to detect if service is alive',
  })
  @ApiResponse({ status: 200, description: 'Service is alive' })
  getLiveness() {
    return { status: 'alive', timestamp: new Date().toISOString() };
  }

  /**
   * GET /health/ready
   * Kubernetes readiness probe - can the service receive traffic?
   */
  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe',
    description: 'Used by Kubernetes/cloud platforms to determine if service is ready for traffic',
  })
  @ApiResponse({ status: 200, description: 'Service is ready' })
  @ApiResponse({ status: 503, description: 'Service is not ready' })
  getReadiness() {
    // En producción, aquí iría validación de conexiones a BD, cache, etc.
    const isReady = true; // simplificado para este ejemplo

    if (!isReady) {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        timestamp: new Date().toISOString(),
      });
    }

    return { status: 'ready', timestamp: new Date().toISOString() };
  }
}
