import { z } from 'zod';
import { IsoDateSchema } from '../date.js';

/**
 * État futur du résumé d'un événement (Mistral) — préparé, pas encore utilisé.
 * Union discriminée sur `status` : chaque état ne porte que les champs qui
 * ont un sens pour lui (pas de `text` tant que le résumé n'est pas prêt).
 */
export const SummaryStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }),
  z.object({ status: z.literal('ready'), text: z.string().min(1), generatedAt: IsoDateSchema }),
  z.object({
    status: z.literal('failed'),
    reason: z.string().min(1),
    attempts: z.number().int().positive(),
  }),
]);
export type SummaryState = z.output<typeof SummaryStateSchema>;
