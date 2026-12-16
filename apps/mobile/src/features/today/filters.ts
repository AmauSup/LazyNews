import { CATEGORIES, type Category, type SourceId, type SourceSummary, type TodayEvent } from '@lazynews/shared';

/**
 * Filtres de l'écran, en unions discriminées :
 * - « À la une » : toutes les rubriques sauf les chroniques ;
 * - une rubrique précise (y compris « Chroniques & idées ») ;
 * - tous les médias, ou un seul.
 */
export type CategoryFilter = { readonly kind: 'headlines' } | { readonly kind: 'category'; readonly category: Category };
export type SourceFilter = { readonly kind: 'all' } | { readonly kind: 'source'; readonly sourceId: SourceId };

export interface Filters {
  readonly category: CategoryFilter;
  readonly source: SourceFilter;
}

export const DEFAULT_FILTERS: Filters = { category: { kind: 'headlines' }, source: { kind: 'all' } };

/** Un sujet couvert par plusieurs médias va dans « À la une », les autres dans « En bref ». */
export const MIN_SOURCES_FOR_HEADLINE = 2;

function matchesCategory(event: TodayEvent, filter: CategoryFilter): boolean {
  switch (filter.kind) {
    case 'headlines':
      return event.category !== 'opinion';
    case 'category':
      return event.category === filter.category;
  }
}

function matchesSource(event: TodayEvent, filter: SourceFilter): boolean {
  switch (filter.kind) {
    case 'all':
      return true;
    case 'source':
      return event.sources.some((source) => source.id === filter.sourceId);
  }
}

export interface FilteredEvents {
  /** Sujets couverts par plusieurs médias */
  readonly headlines: readonly TodayEvent[];
  /** Sujets couverts par un seul média */
  readonly briefs: readonly TodayEvent[];
}

export function applyFilters(events: readonly TodayEvent[], filters: Filters): FilteredEvents {
  const kept = events.filter(
    (event) => matchesCategory(event, filters.category) && matchesSource(event, filters.source),
  );
  return {
    headlines: kept.filter((event) => event.sources.length >= MIN_SOURCES_FOR_HEADLINE),
    briefs: kept.filter((event) => event.sources.length < MIN_SOURCES_FOR_HEADLINE),
  };
}

/** Rubriques présentes, dans l'ordre officiel, avec leur nombre de sujets. */
export function categoryCounts(events: readonly TodayEvent[]): readonly { category: Category; count: number }[] {
  return CATEGORIES.map((category) => ({
    category,
    count: events.filter((event) => event.category === category).length,
  })).filter(({ count }) => count > 0);
}

/** Médias présents dans les sujets, triés par nom. */
export function availableSources(events: readonly TodayEvent[]): readonly SourceSummary[] {
  const byId = new Map<SourceId, SourceSummary>();
  for (const event of events) for (const source of event.sources) byId.set(source.id, source);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
