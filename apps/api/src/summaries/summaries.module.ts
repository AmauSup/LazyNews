import { Logger, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { EventsModule } from '../events/events.module.js';
import { MistralClient, type EventSummarizer } from './mistral.client.js';
import { SummariesController } from './summaries.controller.js';
import { MISTRAL, SUMMARY_OPTIONS, SummaryService, type SummaryOptions } from './summary.service.js';
import { UsageRepository } from './usage.repository.js';

@Module({
  imports: [EventsModule],
  controllers: [SummariesController],
  providers: [
    {
      provide: MISTRAL,
      inject: [ENV],
      useFactory: (env: Env): EventSummarizer | null => {
        if (env.MISTRAL_API_KEY === undefined) {
          Logger.warn('MISTRAL_API_KEY absente : les sujets ne seront pas résumés', 'SummariesModule');
          return null;
        }
        return new MistralClient(env.MISTRAL_API_KEY, env.MISTRAL_MODEL);
      },
    },
    {
      provide: SUMMARY_OPTIONS,
      inject: [ENV],
      useFactory: (env: Env): SummaryOptions => ({ dailyTokenBudget: env.MISTRAL_DAILY_TOKEN_BUDGET }),
    },
    UsageRepository,
    SummaryService,
  ],
  exports: [SummaryService],
})
export class SummariesModule {}
