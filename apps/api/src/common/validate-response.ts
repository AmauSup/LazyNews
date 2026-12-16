import type { z } from 'zod';

/**
 * Valide une réponse avec le schéma partagé avant de l'envoyer.
 * Le paramètre `data` est typé par l'entrée du schéma : une erreur de forme
 * est donc détectée à la compilation, et la validation à l'exécution
 * garantit que l'appli reçoit exactement ce que décrit le schéma.
 */
export function validateResponse<S extends z.ZodType>(schema: S, data: z.input<S>): z.output<S> {
  return schema.parse(data);
}
