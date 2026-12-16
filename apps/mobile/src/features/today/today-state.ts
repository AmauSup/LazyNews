import { assertNever, type Result, type TodayEvent, type TodayEventsResponse } from '@lazynews/shared';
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
      /** Rechargement en cours : la liste reste affichée pendant ce temps */
      readonly refreshing: boolean;
    };

/** Fonction pure (testable sans React) : réponse de l'API → état de l'écran. */
export function toScreenState(result: Result<TodayEventsResponse, ApiError>): TodayScreenState {
  if (!result.ok) return { status: 'error', error: result.error };
  const { events, summariesEnabled } = result.value;
  return events.length === 0
    ? { status: 'empty' }
    : { status: 'success', events, summariesEnabled, refreshing: false };
}

/** Début d'un rechargement : on garde la liste si on en a une, sinon on affiche le chargement. */
export function startReload(previous: TodayScreenState): TodayScreenState {
  return previous.status === 'success' ? { ...previous, refreshing: true } : { status: 'loading' };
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
    default:
      // Tous les cas sont traités : ici `error` est de type never
      return assertNever(error);
  }
}

/** Ce que la carte affiche à la place du résumé (union discriminée, calculée hors de React). */
export type SummaryDisplay =
  | { readonly kind: 'summary'; readonly text: string }
  | { readonly kind: 'notice'; readonly text: string }
  | { readonly kind: 'lead'; readonly text: string }
  | { readonly kind: 'none' };

export function summaryDisplay(event: TodayEvent, summariesEnabled: boolean): SummaryDisplay {
  // Chapô de l'article le plus représentatif du sujet (choisi par l'API)
  const { lead } = event;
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
