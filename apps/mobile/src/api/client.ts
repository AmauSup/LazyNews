import {
  err,
  ok,
  TodayArticlesResponseSchema,
  type Result,
  type TodayArticlesResponse,
} from '@lazynews/shared';
import { z } from 'zod';
import { config } from '../config';

/** Erreurs possibles d'un appel à l'API, en union discriminée sur `kind`. */
export type ApiError =
  | { readonly kind: 'NETWORK'; readonly message: string }
  | { readonly kind: 'HTTP'; readonly status: number }
  | { readonly kind: 'INVALID_RESPONSE'; readonly details: string };

/**
 * Appelle GET /articles/today.
 * Le JSON reçu est `unknown` : il est validé par le schéma partagé, qui
 * transforme au passage les dates ISO en objets Date (codec zod).
 */
export async function fetchTodayArticles(
  signal?: AbortSignal,
): Promise<Result<TodayArticlesResponse, ApiError>> {
  let response: Response;
  try {
    response = await fetch(`${config.EXPO_PUBLIC_API_URL}/articles/today`, signal ? { signal } : {});
  } catch (error: unknown) {
    return err({ kind: 'NETWORK', message: error instanceof Error ? error.message : String(error) });
  }
  if (!response.ok) return err({ kind: 'HTTP', status: response.status });

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return err({ kind: 'INVALID_RESPONSE', details: 'Réponse non JSON' });
  }
  const parsed = TodayArticlesResponseSchema.safeParse(json);
  if (!parsed.success) {
    return err({ kind: 'INVALID_RESPONSE', details: z.prettifyError(parsed.error) });
  }
  return ok(parsed.data);
}
