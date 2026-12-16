import { Controller, Get } from '@nestjs/common';
import { HealthResponseSchema, type HealthResponse } from '@lazynews/shared';
import { validateResponse } from '../common/validate-response.js';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return validateResponse(HealthResponseSchema, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
    });
  }
}
