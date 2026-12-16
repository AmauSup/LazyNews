import type { TodayArticle } from '@lazynews/shared';
import type { ArticleRow, SourceRow } from '../db/schema.js';

/**
 * Ce dont le presenter a besoin, et rien de plus.
 * PICK sur la ligne d'article (pas de guid ni de date de récupération, internes)
 * et PICK sur le média (seulement son id et son nom).
 */
export type ArticleWithSourceRow = Pick<ArticleRow, 'id' | 'title' | 'lead' | 'url' | 'category' | 'publishedAt'> & {
  readonly source: Pick<SourceRow, 'id' | 'name'>;
};

/** PRESENTER : ligne de la base → DTO de sortie TodayArticle (construit champ par champ). */
export const ArticlePresenter = {
  toTodayArticle(row: ArticleWithSourceRow): TodayArticle {
    return {
      id: row.id,
      title: row.title,
      lead: row.lead,
      url: row.url,
      category: row.category,
      publishedAt: row.publishedAt,
      source: { id: row.source.id, name: row.source.name },
    };
  },
};
