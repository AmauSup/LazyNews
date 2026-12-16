/**
 * Résultat d'une opération qui peut échouer, sans exception.
 * Union discriminée sur `ok` : après `if (result.ok)`, TypeScript sait que
 * `result.value` existe ; dans le `else`, seul `result.error` est accessible.
 * L'appelant est donc obligé de traiter le cas d'erreur pour lire la valeur.
 */
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
