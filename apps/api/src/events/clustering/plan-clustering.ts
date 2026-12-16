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

/** Décision de regroupement, appliquée ensuite en base par l'appelant. */
export interface ClusteringPlan {
  /** Articles rattachés à un événement existant */
  readonly joins: readonly { readonly articleId: ArticleId; readonly eventId: EventId }[];
  /** Nouveaux événements à créer : chaque groupe liste ses articles (le premier est le plus ancien) */
  readonly newEvents: readonly (readonly ArticleId[])[];
}

/** Cible d'un groupe : un événement existant ou un nouvel événement (union discriminée). */
type GroupTarget =
  | { readonly kind: 'existing'; readonly eventId: EventId }
  | { readonly kind: 'new'; readonly members: ArticleId[] };

interface Group {
  readonly target: GroupTarget;
  readonly centroid: Map<string, number>;
  latestPublishedAt: Date;
}

/**
 * Rattache chaque nouvel article au groupe le plus proche (similarité cosinus
 * TF-IDF avec le centre du groupe), ou crée un groupe s'il n'y en a aucun
 * d'assez proche. Fonction pure : aucune base, aucun réseau, donc testable.
 */
export function planClustering(
  existing: readonly ExistingEvent[],
  pending: readonly ClusterArticle[],
  options: ClusteringOptions = DEFAULT_CLUSTERING_OPTIONS,
): ClusteringPlan {
  const allArticles = [...existing.flatMap((event) => event.articles), ...pending];
  const frequencies = new Map(allArticles.map((a) => [a.id, termFrequencies(a)]));
  const idf = inverseDocumentFrequencies([...frequencies.values()]);
  const vectorOf = (article: ClusterArticle): SparseVector =>
    tfidfVector(frequencies.get(article.id) ?? new Map(), idf);

  const groups: Group[] = existing.map((event) => {
    const centroid = new Map<string, number>();
    for (const article of event.articles) addInto(centroid, vectorOf(article));
    return {
      target: { kind: 'existing', eventId: event.id },
      centroid,
      latestPublishedAt: latest(event.articles),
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
      if (article.publishedAt > group.latestPublishedAt) group.latestPublishedAt = article.publishedAt;
      if (group.target.kind === 'existing') {
        joins.push({ articleId: article.id, eventId: group.target.eventId });
      } else {
        group.target.members.push(article.id);
      }
    } else {
      const centroid = new Map<string, number>();
      addInto(centroid, vector);
      groups.push({
        target: { kind: 'new', members: [article.id] },
        centroid,
        latestPublishedAt: article.publishedAt,
      });
    }
  }

  const newEvents = groups.flatMap((group) =>
    group.target.kind === 'new' ? [group.target.members] : [],
  );
  return { joins, newEvents };
}

function latest(articles: readonly ClusterArticle[]): Date {
  return new Date(Math.max(0, ...articles.map((a) => a.publishedAt.getTime())));
}
