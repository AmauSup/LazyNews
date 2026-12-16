import { Module } from '@nestjs/common';
import { ArticlesModule } from '../articles/articles.module.js';
import { EventsModule } from '../events/events.module.js';
import { FeedReaderService } from '../feeds/feed-reader.service.js';
import { SourcesModule } from '../sources/sources.module.js';
import { SummariesModule } from '../summaries/summaries.module.js';
import { IngestController } from './ingest.controller.js';
import { IngestScheduler } from './ingest.scheduler.js';
import { IngestService } from './ingest.service.js';

@Module({
  imports: [ArticlesModule, EventsModule, SourcesModule, SummariesModule],
  controllers: [IngestController],
  providers: [FeedReaderService, IngestService, IngestScheduler],
})
export class IngestModule {}
