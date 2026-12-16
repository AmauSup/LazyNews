import { Module } from '@nestjs/common';
import { ArticlesModule } from '../articles/articles.module.js';
import { FeedReaderService } from '../feeds/feed-reader.service.js';
import { SourcesRepository } from '../sources/sources.repository.js';
import { IngestService } from './ingest.service.js';

@Module({
  imports: [ArticlesModule],
  providers: [FeedReaderService, SourcesRepository, IngestService],
  exports: [IngestService],
})
export class IngestModule {}
