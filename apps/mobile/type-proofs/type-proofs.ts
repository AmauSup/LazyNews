/**
 * PREUVES DE TYPAGE côté appli — vérifiées par `pnpm typecheck`, jamais exécutées.
 * Chaque ligne précédée de `// @ts-expect-error` est volontairement fausse :
 * si TypeScript l'acceptait, la compilation échouerait (« Unused '@ts-expect-error' directive »).
 */
import { TodayEventsResponseSchema, type SourceId } from '@lazynews/shared';
import { getJson } from '../src/api/client';
import type { CategoryFilter, SourceFilter } from '../src/features/today/filters';
import type { TodayScreenState } from '../src/features/today/today-state';

// Type littéral de gabarit : le chemin doit commencer par « / »
// @ts-expect-error — 'events/today' ne correspond pas au motif `/${string}`
void getJson('events/today', TodayEventsResponseSchema);
void getJson('/events/today', TodayEventsResponseSchema); // ✓

// Filtres : un filtre par média exige un vrai SourceId, pas une chaîne quelconque
// @ts-expect-error — une string n'est pas un SourceId
export const badSourceFilter: SourceFilter = { kind: 'source', sourceId: 'le-monde' };
// @ts-expect-error — 'meteo' n'est pas une rubrique connue
export const badCategoryFilter: CategoryFilter = { kind: 'category', category: 'meteo' };

// État de l'écran : une liste ne peut pas exister pendant le chargement
// @ts-expect-error — la variante « loading » n'a pas de propriété events
export const loadingWithList: TodayScreenState = { status: 'loading', events: [] };

export function sourceFilterOf(sourceId: SourceId): SourceFilter {
  return { kind: 'source', sourceId }; // ✓ un SourceId issu du schéma
}
