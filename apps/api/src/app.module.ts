import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { DbModule } from './db/db.module.js';
import { HealthController } from './health/health.controller.js';
import { IngestModule } from './ingest/ingest.module.js';

@Module({
  imports: [ConfigModule, DbModule, IngestModule],
  controllers: [HealthController],
})
export class AppModule {}
