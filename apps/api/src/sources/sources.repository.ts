import { Inject, Injectable } from '@nestjs/common';
import type { SourceId } from '@lazynews/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { sources, type SourceRow } from '../db/schema.js';

@Injectable()
export class SourcesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Sources actives, éventuellement limitées à une liste d'identifiants. */
  findActive(ids?: readonly SourceId[]): Promise<SourceRow[]> {
    return this.db
      .select()
      .from(sources)
      .where(
        and(
          eq(sources.isActive, true),
          ids === undefined ? undefined : inArray(sources.id, [...ids]),
        ),
      );
  }
}
