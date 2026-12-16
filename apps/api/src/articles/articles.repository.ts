import { Inject, Injectable } from '@nestjs/common';
import type { SourceId, TodayArticle } from '@lazynews/shared';
import { desc, eq, gte } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { articles, sources } from '../db/schema.js';
import type { ParsedArticle } from '../feeds/feed-reader.service.js';

/** Garde-fou : nombre maximum d'articles renvoyés par requête. */
const MAX_ARTICLES = 500;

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

  /**
   * Articles publiés depuis `since`, du plus récent au plus ancien.
   * Le type de retour est celui du schéma partagé : si la sélection ne
   * correspond pas à TodayArticle, la compilation échoue.
   */
  findPublishedSince(since: Date): Promise<TodayArticle[]> {
    return this.db
      .select({
        id: articles.id,
        title: articles.title,
        lead: articles.lead,
        url: articles.url,
        category: articles.category,
        publishedAt: articles.publishedAt,
        source: { id: sources.id, name: sources.name },
      })
      .from(articles)
      .innerJoin(sources, eq(articles.sourceId, sources.id))
      .where(gte(articles.publishedAt, since))
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(MAX_ARTICLES);
  }
}
