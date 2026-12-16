import { CATEGORIES, SUMMARY_STATUSES, type ArticleId, type EventId, type SourceId } from '@lazynews/shared';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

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

/** Les valeurs de l'enum viennent du schéma zod partagé : une seule source de vérité. */
export const summaryStatus = pgEnum('summary_status', SUMMARY_STATUSES);
export const category = pgEnum('category', CATEGORIES);

/**
 * Un événement regroupe les articles qui parlent du même sujet.
 * L'état du résumé (union discriminée côté TypeScript) est stocké à plat ;
 * les contraintes CHECK garantissent qu'il reste cohérent en base.
 */
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<EventId>(),
    /** Titre provisoire : celui de l'article le plus représentatif (mis à jour au regroupement) */
    title: text('title').notNull(),
    /** Titre neutre proposé par Mistral ; prioritaire sur `title` quand il existe */
    headline: text('headline'),
    /** Article le plus proche du centre du sujet (titre et chapô affichés en attendant le résumé) */
    representativeArticleId: uuid('representative_article_id')
      .references((): AnyPgColumn => articles.id, { onDelete: 'set null' })
      .$type<ArticleId>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastPublishedAt: timestamp('last_published_at', { withTimezone: true }).notNull(),
    summaryStatus: summaryStatus('summary_status').notNull().default('pending'),
    summaryText: text('summary_text'),
    summaryGeneratedAt: timestamp('summary_generated_at', { withTimezone: true }),
    summaryFailureReason: text('summary_failure_reason'),
    summaryAttempts: integer('summary_attempts').notNull().default(0),
    /** Nombre d'articles au moment du dernier résumé (pour le régénérer si le sujet grossit) */
    summarizedArticleCount: integer('summarized_article_count').notNull().default(0),
  },
  (t) => [
    index('events_last_published_at_idx').on(t.lastPublishedAt.desc()),
    check(
      'events_summary_ready_check',
      sql`${t.summaryStatus} <> 'ready' OR (${t.summaryText} IS NOT NULL AND ${t.summaryGeneratedAt} IS NOT NULL)`,
    ),
    check(
      'events_summary_failed_check',
      sql`${t.summaryStatus} <> 'failed' OR (${t.summaryFailureReason} IS NOT NULL AND ${t.summaryAttempts} > 0)`,
    ),
  ],
);

export const articles = pgTable(
  'articles',
  {
    id: uuid('id').primaryKey().defaultRandom().$type<ArticleId>(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' })
      .$type<SourceId>(),
    /** null tant que l'article n'a pas été rattaché à un événement */
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'set null' })
      .$type<EventId>(),
    title: text('title').notNull(),
    lead: text('lead'),
    category: category('category').notNull().default('autre'),
    url: text('url').notNull(),
    guid: text('guid').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Règle des doublons : un même guid ne peut apparaître qu'une fois par média
    unique('articles_source_guid_unique').on(t.sourceId, t.guid),
    index('articles_published_at_idx').on(t.publishedAt.desc()),
    index('articles_event_id_idx').on(t.eventId),
  ],
);

/** Un appel réussi à Mistral et les tokens consommés (suivi du coût, budget quotidien). */
export const mistralUsage = pgTable(
  'mistral_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'set null' })
      .$type<EventId>(),
    model: text('model').notNull(),
    promptTokens: integer('prompt_tokens').notNull(),
    completionTokens: integer('completion_tokens').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('mistral_usage_created_at_idx').on(t.createdAt)],
);

/** Types déduits des tables : ce qu'on lit (Select) et ce qu'on insère (Insert). */
export type SourceRow = typeof sources.$inferSelect;
export type NewSourceRow = typeof sources.$inferInsert;
export type EventRow = typeof events.$inferSelect;
export type ArticleRow = typeof articles.$inferSelect;
export type NewArticleRow = typeof articles.$inferInsert;
