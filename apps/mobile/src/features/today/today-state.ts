import type { Result, TodayArticle, TodayArticlesResponse } from '@lazynews/shared';
import type { ApiError } from '../../api/client';

/**
 * État de l'écran « Articles du jour » : union discriminée sur `status`.
 * Chaque état ne porte que ses propres données : impossible d'afficher
 * une liste pendant le chargement, ou une erreur sans message.
 */
export type TodayScreenState =
  | { readonly status: 'loading' }
  | { readonly status: 'empty' }
  | { readonly status: 'error'; readonly error: ApiError }
  | { readonly status: 'success'; readonly articles: readonly TodayArticle[] };

/** Fonction pure (testable sans React) : réponse de l'API → état de l'écran. */
export function toScreenState(result: Result<TodayArticlesResponse, ApiError>): TodayScreenState {
  if (!result.ok) return { status: 'error', error: result.error };
  const { articles } = result.value;
  return articles.length === 0 ? { status: 'empty' } : { status: 'success', articles };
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
