import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { sources, type SourceRow } from '../db/schema.js';

@Injectable()
export class SourcesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  findActive(): Promise<SourceRow[]> {
    return this.db.select().from(sources).where(eq(sources.isActive, true));
  }
}
