import { z } from 'zod';

/**
 * Schémas des réponses HTTP de l'API.
 * L'API valide sa réponse avec ces schémas avant de l'envoyer,
 * et l'appli valide ce qu'elle reçoit avec les mêmes schémas.
 */

/** GET /health */
export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  uptimeSeconds: z.number().nonnegative(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
