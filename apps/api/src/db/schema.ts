import type { ArticleId, SourceId } from '@lazynews/shared';
import { boolean, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

/**
 * Schéma de la base. `$type<SourceId>()` relie la colonne au type branded :
 * une ligne lue en base a donc déjà un `id: SourceId`, et Drizzle refuse
 * qu'on insère un ArticleId dans `articles.source_id`.
 */

export const sources = pgTable('sources', {
  id: uuid('id').primaryKey().defaultRandom().$type<SourceId>(),
  name: text('name').notNull(),
  feedUrl: text('feed_url').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const articles = pgTable(
  'articles',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<ArticleId>(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' })
      .$type<SourceId>(),
    title: text('title').notNull(),
    lead: text('lead'),
    url: text('url').notNull(),
    guid: text('guid').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Règle des doublons : un même guid ne peut apparaître qu'une fois par média
    unique('articles_source_guid_unique').on(t.sourceId, t.guid),
    index('articles_published_at_idx').on(t.publishedAt.desc()),
  ],
);

/** Types déduits des tables : ce qu'on lit (Select) et ce qu'on insère (Insert). */
export type SourceRow = typeof sources.$inferSelect;
export type NewSourceRow = typeof sources.$inferInsert;
export type ArticleRow = typeof articles.$inferSelect;
export type NewArticleRow = typeof articles.$inferInsert;
