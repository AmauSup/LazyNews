import { Logger, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { EventsModule } from '../events/events.module.js';
import { MistralClient, type EventSummarizer } from './mistral.client.js';
import { MISTRAL, SummaryService } from './summary.service.js';

@Module({
  imports: [EventsModule],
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
    SummaryService,
  ],
  exports: [SummaryService],
})
export class SummariesModule {}
