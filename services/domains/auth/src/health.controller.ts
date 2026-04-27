import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthHealthResponseSchema } from '@collexionis/lib';
import { enforceContract } from './contracts/auth-contract.enforcer';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Health check endpoint' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  check() {
    const response = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'auth',
      uptime: process.uptime(),
    };
    return enforceContract(AuthHealthResponseSchema, response, 'auth.health.check.response');
  }
}
