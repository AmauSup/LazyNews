import { Controller, Get } from '@nestjs/common';
import { MistralUsageResponseSchema, type MistralUsageResponse } from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';
import { SummaryService } from './summary.service.js';

@Controller('summaries')
export class SummariesController {
  constructor(private readonly summaryService: SummaryService) {}

  /** Consommation Mistral du jour : appels, tokens, budget et coût estimé. */
  @Get('usage')
  async usage(): Promise<MistralUsageResponse> {
    return encodeResponse(MistralUsageResponseSchema, await this.summaryService.usageToday());
  }
}
