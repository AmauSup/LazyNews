import { Controller, Get } from '@nestjs/common';
import { HealthResponseSchema, type HealthResponse } from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return encodeResponse(HealthResponseSchema, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
    });
  }
}
