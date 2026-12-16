import { err, ok, TodayEventsResponseSchema, type Result, type TodayEventsResponse } from '@lazynews/shared';
import { z } from 'zod';
import { config } from '../config';

/** Erreurs possibles d'un appel à l'API, en union discriminée sur `kind`. */
export type ApiError =
  | { readonly kind: 'NETWORK'; readonly message: string }
  | { readonly kind: 'HTTP'; readonly status: number }
  | { readonly kind: 'INVALID_RESPONSE'; readonly details: string };

/**
 * GET générique : le type du résultat est déduit du schéma passé en paramètre.
 * Le JSON reçu est `unknown` ; il n'est utilisable qu'une fois validé (et ses
 * dates ISO transformées en objets Date par le codec du schéma).
 */
export async function getJson<S extends z.ZodType>(
  path: `/${string}`,
  schema: S,
  signal?: AbortSignal,
): Promise<Result<z.output<S>, ApiError>> {
  let response: Response;
  try {
    response = await fetch(`${config.EXPO_PUBLIC_API_URL}${path}`, signal ? { signal } : {});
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
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return err({ kind: 'INVALID_RESPONSE', details: z.prettifyError(parsed.error) });
  }
  return ok(parsed.data);
}

/** Sujets des dernières 24 h. */
export function fetchTodayEvents(signal?: AbortSignal): Promise<Result<TodayEventsResponse, ApiError>> {
  return getJson('/events/today', TodayEventsResponseSchema, signal);
}
