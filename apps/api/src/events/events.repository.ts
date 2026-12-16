import { Inject, Injectable } from '@nestjs/common';
import type { Category, EventId, SourceSummary, TodayArticle, TodayEvent } from '@lazynews/shared';
import { count, countDistinct, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { ArticlePresenter } from '../articles/article.presenter.js';
import { DB } from '../db/db.module.js';
import { articles, events, sources, type EventRow } from '../db/schema.js';
import type { ClusterArticle, ClusteringPlan, ExistingEvent } from './clustering/plan-clustering.js';
import {
  MIN_SOURCES_FOR_SUMMARY,
  summaryStateFromColumns,
  type SummaryCandidate,
} from '../summaries/summary-state.js';

/** Ligne de la requête « sujets du jour » : un article avec son média et son événement. */
interface TodayEventRow {
  readonly article: TodayArticle;
  readonly event: EventRow;
}

/** Événement candidat au résumé, avec ses compteurs. */
export interface EventForSummary extends SummaryCandidate {
  readonly id: EventId;
}

@Injectable()
export class EventsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Articles publiés depuis `since`, séparés en « déjà rattachés » et « à rattacher ». */
  async findClusteringInput(since: Date): Promise<{ existing: ExistingEvent[]; pending: ClusterArticle[] }> {
    const rows = await this.db
      .select({
        id: articles.id,
        title: articles.title,
        lead: articles.lead,
        publishedAt: articles.publishedAt,
        eventId: articles.eventId,
      })
      .from(articles)
      .where(gte(articles.publishedAt, since));

    const byEvent = new Map<EventId, ClusterArticle[]>();
    const pending: ClusterArticle[] = [];
    for (const { eventId, ...article } of rows) {
      if (eventId === null) {
        pending.push(article);
      } else {
        const list = byEvent.get(eventId) ?? [];
        list.push(article);
        byEvent.set(eventId, list);
      }
    }
    const existing = [...byEvent].map(([id, list]) => ({ id, articles: list }));
    return { existing, pending };
  }

  /** Applique un plan de regroupement dans une transaction : tout ou rien. */
  async applyClusteringPlan(plan: ClusteringPlan, known: readonly ClusterArticle[]): Promise<void> {
    // `known` : tous les articles de la fenêtre (déjà rattachés et nouveaux)
    const byId = new Map(known.map((article) => [article.id, article]));
    await this.db.transaction(async (tx) => {
      for (const { memberIds, representativeId } of plan.newEvents) {
        const members = memberIds.flatMap((id) => {
          const article = byId.get(id);
          return article === undefined ? [] : [article];
        });
        const representative = byId.get(representativeId);
        if (representative === undefined || members.length === 0) continue;
        const [created] = await tx
          .insert(events)
          .values({
            // Titre provisoire : celui de l'article représentatif (Mistral proposera un titre neutre)
            title: representative.title,
            representativeArticleId: representative.id,
            lastPublishedAt: new Date(Math.max(...members.map((a) => a.publishedAt.getTime()))),
          })
          .returning({ id: events.id });
        if (created === undefined) throw new Error('Événement non créé');
        await tx.update(articles).set({ eventId: created.id }).where(inArray(articles.id, [...memberIds]));
      }

      for (const { eventId, articleId } of plan.representatives) {
        const representative = byId.get(articleId);
        if (representative === undefined) continue;
        await tx
          .update(events)
          .set({ title: representative.title, representativeArticleId: representative.id })
          .where(eq(events.id, eventId));
      }

      for (const { articleId, eventId } of plan.joins) {
        const article = byId.get(articleId);
        if (article === undefined) continue;
        await tx.update(articles).set({ eventId }).where(eq(articles.id, articleId));
        await tx
          .update(events)
          .set({ lastPublishedAt: sql`greatest(${events.lastPublishedAt}, ${article.publishedAt})` })
          .where(eq(events.id, eventId));
      }
    });
  }

  /** Événements récents avec leurs compteurs, pour décider lesquels résumer. */
  async findForSummary(since: Date): Promise<EventForSummary[]> {
    const rows = await this.db
      .select({
        event: events,
        articleCount: count(articles.id),
        sourceCount: countDistinct(articles.sourceId),
      })
      .from(events)
      .innerJoin(articles, eq(articles.eventId, events.id))
      .where(gte(events.lastPublishedAt, since))
      .groupBy(events.id)
      .having(sql`count(distinct ${articles.sourceId}) >= ${MIN_SOURCES_FOR_SUMMARY}`)
      .orderBy(desc(countDistinct(articles.sourceId)), desc(events.lastPublishedAt));
    return rows.map(({ event, articleCount, sourceCount }) => ({
      id: event.id,
      state: summaryStateFromColumns(event),
      articleCount,
      sourceCount,
      summarizedArticleCount: event.summarizedArticleCount,
    }));
  }

  /** Articles d'un événement, du plus récent au plus ancien, avec le nom du média. */
  findArticlesOfEvent(eventId: EventId): Promise<{ sourceName: string; title: string; lead: string | null }[]> {
    return this.db
      .select({ sourceName: sources.name, title: articles.title, lead: articles.lead })
      .from(articles)
      .innerJoin(sources, eq(articles.sourceId, sources.id))
      .where(eq(articles.eventId, eventId))
      .orderBy(desc(articles.publishedAt));
  }

  async updateEvent(eventId: EventId, values: Partial<Omit<EventRow, 'id'>>): Promise<void> {
    await this.db.update(events).set(values).where(eq(events.id, eventId));
  }

  /** Sujets ayant au moins un article publié depuis `since`. */
  async findTodayEvents(since: Date): Promise<TodayEvent[]> {
    // Drizzle n'accepte qu'un niveau d'imbrication : on sélectionne à plat puis on reconstruit
    const rows = await this.db
      .select({
        article: {
          id: articles.id,
          title: articles.title,
          lead: articles.lead,
          url: articles.url,
          category: articles.category,
          publishedAt: articles.publishedAt,
        },
        source: { id: sources.id, name: sources.name },
        event: events,
      })
      .from(articles)
      .innerJoin(sources, eq(articles.sourceId, sources.id))
      .innerJoin(events, eq(articles.eventId, events.id))
      .where(gte(articles.publishedAt, since))
      .orderBy(desc(articles.publishedAt));
    return groupIntoEvents(
      rows.map(({ article, source, event }) => ({ article: ArticlePresenter.toTodayArticle({ ...article, source }), event })),
    );
  }
}

/**
 * Regroupe les lignes (une par article) en sujets.
 * Tri : d'abord les sujets couverts par le plus de médias, puis les plus récents.
 * Les lignes arrivent triées par date décroissante, donc le premier article est le plus récent.
 */
export function groupIntoEvents(rows: readonly TodayEventRow[]): TodayEvent[] {
  const grouped = new Map<EventId, { event: EventRow; articles: TodayArticle[] }>();
  for (const { article, event } of rows) {
    const entry = grouped.get(event.id) ?? { event, articles: [] };
    entry.articles.push(article);
    grouped.set(event.id, entry);
  }

  const result: TodayEvent[] = [];
  for (const { event, articles: list } of grouped.values()) {
    const [latest] = list;
    if (latest === undefined) continue;
    const sourcesById = new Map<string, SourceSummary>(list.map((a) => [a.source.id, a.source]));
    const distinctSources = [...sourcesById.values()];
    const representative = list.find((a) => a.id === event.representativeArticleId);
    result.push({
      id: event.id,
      // Titre Mistral s'il existe, sinon celui de l'article représentatif
      title: event.headline ?? event.title,
      lead: representative?.lead ?? list.find((a) => a.lead !== null)?.lead ?? null,
      category: majorityCategory(list),
      lastPublishedAt: latest.publishedAt,
      sources: distinctSources,
      articles: list,
      summary:
        distinctSources.length >= MIN_SOURCES_FOR_SUMMARY ? summaryStateFromColumns(event) : null,
    });
  }
  return result.sort(
    (a, b) =>
      b.sources.length - a.sources.length ||
      b.lastPublishedAt.getTime() - a.lastPublishedAt.getTime(),
  );
}

/**
 * Rubrique la plus fréquente ; à égalité, celle de l'article le plus récent (premier de la liste).
 * « opinion » et « autre » ne l'emportent que si aucun article n'a de rubrique d'actualité :
 * un sujet commenté par des chroniqueurs reste un sujet politique, international…
 */
export function majorityCategory(list: readonly TodayArticle[]): Category {
  const weak = new Set<Category>(['opinion', 'autre']);
  const news = list.filter((article) => !weak.has(article.category));
  const pool = news.length > 0 ? news : list;
  const counts = new Map<Category, number>();
  for (const article of pool) counts.set(article.category, (counts.get(article.category) ?? 0) + 1);
  let best: { category: Category; count: number } = { category: 'autre', count: 0 };
  for (const [category, count] of counts) if (count > best.count) best = { category, count };
  return best.category;
}
