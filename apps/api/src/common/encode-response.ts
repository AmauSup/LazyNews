import { z } from 'zod';

/**
 * Prépare une réponse avec le schéma partagé avant de l'envoyer.
 * - `data` est typé par la sortie du schéma (z.output : dates en Date) ;
 *   une erreur de forme est donc détectée à la compilation.
 * - z.encode applique les codecs (Date → chaîne ISO) et vérifie la valeur
 *   à l'exécution : l'appli reçoit exactement ce que décrit le schéma.
 */
export function encodeResponse<S extends z.ZodType>(schema: S, data: z.output<S>): z.input<S> {
  return z.encode(schema, data);
}
