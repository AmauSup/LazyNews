import type { ArticleId, EventId } from '@lazynews/shared';
import {
  addInto,
  cosine,
  inverseDocumentFrequencies,
  normalize,
  termFrequencies,
  tfidfVector,
  type SparseVector,
} from './tfidf.js';

/** Article tel que le voit l'algorithme de regroupement. */
export interface ClusterArticle {
  readonly id: ArticleId;
  readonly title: string;
  readonly lead: string | null;
  readonly publishedAt: Date;
}

/** Événement déjà en base, avec ses articles récents. */
export interface ExistingEvent {
  readonly id: EventId;
  readonly articles: readonly ClusterArticle[];
}

export interface ClusteringOptions {
  /** Similarité minimale (cosinus, 0 à 1) pour rattacher un article à un groupe */
  readonly threshold: number;
  /** Écart maximal entre un article et le plus récent du groupe */
  readonly maxGapHours: number;
}

export const DEFAULT_CLUSTERING_OPTIONS: ClusteringOptions = { threshold: 0.2, maxGapHours: 36 };

/** Nouvel événement à créer : ses articles (le premier est le plus ancien) et son article représentatif. */
export interface NewEventPlan {
  readonly memberIds: readonly ArticleId[];
  readonly representativeId: ArticleId;
}

/** Décision de regroupement, appliquée ensuite en base par l'appelant. */
export interface ClusteringPlan {
  /** Articles rattachés à un événement existant */
  readonly joins: readonly { readonly articleId: ArticleId; readonly eventId: EventId }[];
  /** Nouveaux événements à créer */
  readonly newEvents: readonly NewEventPlan[];
  /** Nouvel article représentatif des événements existants qui ont reçu des articles */
  readonly representatives: readonly { readonly eventId: EventId; readonly articleId: ArticleId }[];
}

/** Cible d'un groupe : un événement existant ou un nouvel événement (union discriminée). */
type GroupTarget =
  | { readonly kind: 'existing'; readonly eventId: EventId }
  | { readonly kind: 'new' };

interface Group {
  readonly target: GroupTarget;
  readonly centroid: Map<string, number>;
  /** Tous les articles du groupe, anciens et nouveaux */
  readonly members: ClusterArticle[];
  latestPublishedAt: Date;
  /** Le groupe a reçu au moins un article lors de ce passage */
  touched: boolean;
}

/**
 * Rattache chaque nouvel article au groupe le plus proche (similarité cosinus
 * TF-IDF avec le centre du groupe), ou crée un groupe s'il n'y en a aucun
 * d'assez proche. Désigne aussi, pour chaque groupe modifié, l'article le plus
 * représentatif. Fonction pure : aucune base, aucun réseau, donc testable.
 */
export function planClustering(
  existing: readonly ExistingEvent[],
  pending: readonly ClusterArticle[],
  options: ClusteringOptions = DEFAULT_CLUSTERING_OPTIONS,
): ClusteringPlan {
  const allArticles = [...existing.flatMap((event) => event.articles), ...pending];
  const frequencies = new Map(allArticles.map((a) => [a.id, termFrequencies(a)]));
  const idf = inverseDocumentFrequencies([...frequencies.values()]);
  const vectors = new Map(
    allArticles.map((a) => [a.id, tfidfVector(frequencies.get(a.id) ?? new Map(), idf)]),
  );
  const vectorOf = (article: ClusterArticle): SparseVector => vectors.get(article.id) ?? new Map();

  const groups: Group[] = existing.map((event) => {
    const centroid = new Map<string, number>();
    for (const article of event.articles) addInto(centroid, vectorOf(article));
    return {
      target: { kind: 'existing', eventId: event.id },
      centroid,
      members: [...event.articles],
      latestPublishedAt: latest(event.articles),
      touched: false,
    };
  });

  const joins: { articleId: ArticleId; eventId: EventId }[] = [];
  const maxGapMs = options.maxGapHours * 3_600_000;
  const chronological = [...pending].sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());

  for (const article of chronological) {
    const vector = vectorOf(article);
    let best: { group: Group; score: number } | null = null;
    for (const group of groups) {
      if (Math.abs(article.publishedAt.getTime() - group.latestPublishedAt.getTime()) > maxGapMs) continue;
      const score = cosine(vector, normalize(group.centroid));
      if (best === null || score > best.score) best = { group, score };
    }

    if (best !== null && best.score >= options.threshold) {
      const { group } = best;
      addInto(group.centroid, vector);
      group.members.push(article);
      group.touched = true;
      if (article.publishedAt > group.latestPublishedAt) group.latestPublishedAt = article.publishedAt;
      if (group.target.kind === 'existing') {
        joins.push({ articleId: article.id, eventId: group.target.eventId });
      }
    } else {
      const centroid = new Map<string, number>();
      addInto(centroid, vector);
      groups.push({
        target: { kind: 'new' },
        centroid,
        members: [article],
        latestPublishedAt: article.publishedAt,
        touched: true,
      });
    }
  }

  const newEvents: NewEventPlan[] = [];
  const representatives: { eventId: EventId; articleId: ArticleId }[] = [];
  for (const group of groups) {
    if (!group.touched) continue;
    const representativeId = mostRepresentative(group, vectorOf);
    if (representativeId === undefined) continue;
    switch (group.target.kind) {
      case 'new':
        newEvents.push({ memberIds: group.members.map((a) => a.id), representativeId });
        break;
      case 'existing':
        representatives.push({ eventId: group.target.eventId, articleId: representativeId });
        break;
    }
  }
  return { joins, newEvents, representatives };
}

/** « EN DIRECT – … » : titres de fils d'actualité, peu lisibles comme titre de sujet. */
const LIVE_PREFIX = /^\s*(en direct|direct|live)\b/i;

/**
 * L'article le plus proche du centre du groupe, en préférant ceux qui ont
 * un chapô et qui ne sont pas des directs.
 */
function mostRepresentative(
  group: Group,
  vectorOf: (article: ClusterArticle) => SparseVector,
): ArticleId | undefined {
  const center = normalize(group.centroid);
  let best: { id: ArticleId; score: number } | undefined;
  for (const article of group.members) {
    const penalty = (article.lead === null ? 0.9 : 1) * (LIVE_PREFIX.test(article.title) ? 0.8 : 1);
    const score = cosine(vectorOf(article), center) * penalty;
    if (best === undefined || score > best.score) best = { id: article.id, score };
  }
  return best?.id;
}

function latest(articles: readonly ClusterArticle[]): Date {
  return new Date(Math.max(0, ...articles.map((a) => a.publishedAt.getTime())));
}
