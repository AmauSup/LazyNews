import { Module } from '@nestjs/common';
import { ArticlesModule } from '../articles/articles.module.js';
import { FeedReaderService } from '../feeds/feed-reader.service.js';
import { SourcesRepository } from '../sources/sources.repository.js';
import { IngestController } from './ingest.controller.js';
import { IngestScheduler } from './ingest.scheduler.js';
import { IngestService } from './ingest.service.js';

@Module({
  imports: [ArticlesModule],
  controllers: [IngestController],
  providers: [FeedReaderService, SourcesRepository, IngestService, IngestScheduler],
})
export class IngestModule {}
