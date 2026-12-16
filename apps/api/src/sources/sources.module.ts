import { Module } from '@nestjs/common';
import { SourcesController } from './sources.controller.js';
import { SourcesRepository } from './sources.repository.js';

@Module({
  controllers: [SourcesController],
  providers: [SourcesRepository],
  exports: [SourcesRepository],
})
export class SourcesModule {}
