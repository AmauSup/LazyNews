import type { Result, TodayEvent, TodayEventsResponse } from '@lazynews/shared';
import type { ApiError } from '../../api/client';

/**
 * État de l'écran « Sujets du jour » : union discriminée sur `status`.
 * Chaque état ne porte que ses propres données : impossible d'afficher
 * une liste pendant le chargement, ou une erreur sans message.
 */
export type TodayScreenState =
  | { readonly status: 'loading' }
  | { readonly status: 'empty' }
  | { readonly status: 'error'; readonly error: ApiError }
  | {
      readonly status: 'success';
      readonly events: readonly TodayEvent[];
      readonly summariesEnabled: boolean;
    };

/** Fonction pure (testable sans React) : réponse de l'API → état de l'écran. */
export function toScreenState(result: Result<TodayEventsResponse, ApiError>): TodayScreenState {
  if (!result.ok) return { status: 'error', error: result.error };
  const { events, summariesEnabled } = result.value;
  return events.length === 0 ? { status: 'empty' } : { status: 'success', events, summariesEnabled };
}

/** Message affiché à l'utilisateur pour chaque type d'erreur (switch exhaustif). */
export function errorMessage(error: ApiError): string {
  switch (error.kind) {
    case 'NETWORK':
      return 'Impossible de joindre le serveur. Vérifiez votre connexion.';
    case 'HTTP':
      return `Le serveur a répondu avec une erreur (${error.status}).`;
    case 'INVALID_RESPONSE':
      return 'La réponse du serveur est inattendue.';
  }
}

/** Ce que la carte affiche à la place du résumé (union discriminée, calculée hors de React). */
export type SummaryDisplay =
  | { readonly kind: 'summary'; readonly text: string }
  | { readonly kind: 'notice'; readonly text: string }
  | { readonly kind: 'lead'; readonly text: string }
  | { readonly kind: 'none' };

export function summaryDisplay(event: TodayEvent, summariesEnabled: boolean): SummaryDisplay {
  const lead = event.articles[0]?.lead ?? null;
  const fallback: SummaryDisplay = lead === null ? { kind: 'none' } : { kind: 'lead', text: lead };
  const { summary } = event;
  // null : un seul média, pas de résumé prévu → on montre le chapô
  if (summary === null || !summariesEnabled) return fallback;
  switch (summary.status) {
    case 'ready':
      return { kind: 'summary', text: summary.text };
    case 'pending':
      return { kind: 'notice', text: 'Résumé en cours de rédaction…' };
    case 'failed':
      return fallback;
  }
}
