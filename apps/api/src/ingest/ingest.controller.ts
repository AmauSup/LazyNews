import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  IngestRequestSchema,
  IngestResponseSchema,
  type IngestRequest,
  type IngestResponseJson,
} from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { IngestService } from './ingest.service.js';

@Controller('ingest')
export class IngestController {
  constructor(private readonly ingestService: IngestService) {}

  /** Lance la lecture à la main (démo). Corps optionnel : { "sourceIds": [...] }. */
  @Post()
  @HttpCode(HttpStatus.OK)
  async ingest(
    @Body(new ZodValidationPipe(IngestRequestSchema)) body: IngestRequest,
  ): Promise<IngestResponseJson> {
    const report = await this.ingestService.ingest(body.sourceIds);
    return encodeResponse(IngestResponseSchema, report);
  }
}
