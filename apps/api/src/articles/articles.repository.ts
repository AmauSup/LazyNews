import { Inject, Injectable } from '@nestjs/common';
import type { SourceId } from '@lazynews/shared';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { articles } from '../db/schema.js';
import type { ParsedArticle } from '../feeds/feed-reader.service.js';

@Injectable()
export class ArticlesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Enregistre les articles d'un média et renvoie le nombre de nouveaux.
   * Ceux dont le couple (source_id, guid) existe déjà sont ignorés par
   * PostgreSQL (ON CONFLICT DO NOTHING) : aucun doublon, aucune erreur.
   */
  async insertNew(sourceId: SourceId, items: readonly ParsedArticle[]): Promise<number> {
    if (items.length === 0) return 0;
    const inserted = await this.db
      .insert(articles)
      .values(items.map((item) => ({ ...item, sourceId })))
      .onConflictDoNothing({ target: [articles.sourceId, articles.guid] })
      .returning({ id: articles.id });
    return inserted.length;
  }
}
