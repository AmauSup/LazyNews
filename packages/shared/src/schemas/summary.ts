import { z } from 'zod';
import { IsoDateSchema } from '../date.js';

/** Statuts possibles d'un résumé (réutilisés par l'enum PostgreSQL de l'API). */
/** Tuple littéral (as const) : utilisable tel quel par zod et par pgEnum de Drizzle. */
export const SUMMARY_STATUSES = ['pending', 'ready', 'failed'] as const;
export const SummaryStatusSchema = z.enum(SUMMARY_STATUSES);
export type SummaryStatus = z.infer<typeof SummaryStatusSchema>;

/**
 * État du résumé d'un événement (généré par Mistral).
 * Union discriminée sur `status` : chaque état ne porte que les champs qui
 * ont un sens pour lui (pas de `text` tant que le résumé n'est pas prêt).
 */
export const SummaryStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal(SummaryStatusSchema.enum.pending) }),
  z.object({
    status: z.literal(SummaryStatusSchema.enum.ready),
    text: z.string().min(1),
    generatedAt: IsoDateSchema,
  }),
  z.object({
    status: z.literal(SummaryStatusSchema.enum.failed),
    reason: z.string().min(1),
    attempts: z.number().int().positive(),
  }),
]);
export type SummaryState = z.output<typeof SummaryStateSchema>;
