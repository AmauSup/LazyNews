import { Inject, Injectable } from '@nestjs/common';
import type { EventId, SourceSummary, TodayArticle, TodayEvent } from '@lazynews/shared';
import { count, countDistinct, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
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
  async applyClusteringPlan(plan: ClusteringPlan, pending: readonly ClusterArticle[]): Promise<void> {
    const byId = new Map(pending.map((article) => [article.id, article]));
    await this.db.transaction(async (tx) => {
      for (const memberIds of plan.newEvents) {
        const members = memberIds.flatMap((id) => {
          const article = byId.get(id);
          return article === undefined ? [] : [article];
        });
        const [first] = members;
        if (first === undefined) continue;
        const [created] = await tx
          .insert(events)
          .values({
            // Titre provisoire : celui du premier article, remplacé par celui de Mistral
            title: first.title,
            lastPublishedAt: new Date(Math.max(...members.map((a) => a.publishedAt.getTime()))),
          })
          .returning({ id: events.id });
        if (created === undefined) throw new Error('Événement non créé');
        await tx.update(articles).set({ eventId: created.id }).where(inArray(articles.id, [...memberIds]));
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
      rows.map(({ article, source, event }) => ({ article: { ...article, source }, event })),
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
    result.push({
      id: event.id,
      title: event.title,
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
