import { z } from 'zod';
import { SourceIdSchema } from '../brand.js';
import { IsoDateSchema } from '../date.js';

/** Un média dont on lit le flux RSS. */
export const SourceSchema = z.object({
  id: SourceIdSchema,
  name: z.string().min(1),
  feedUrl: z.url({ protocol: /^https?$/ }),
  isActive: z.boolean(),
  createdAt: IsoDateSchema,
});
/** Type utilisé dans le code (dates en Date). */
export type Source = z.output<typeof SourceSchema>;
/** Forme JSON échangée sur le réseau (dates en string). */
export type SourceJson = z.input<typeof SourceSchema>;

/** Vue réduite d'un média, embarquée dans chaque article renvoyé à l'appli. */
export const SourceSummarySchema = SourceSchema.pick({ id: true, name: true });
export type SourceSummary = z.output<typeof SourceSummarySchema>;
