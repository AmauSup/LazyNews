import { z } from 'zod';
import { ArticleIdSchema, SourceIdSchema } from '../brand.js';
import { IsoDateSchema } from '../date.js';
import { CategorySchema } from './category.js';

/** Un article enregistré en base. */
export const ArticleSchema = z.object({
  id: ArticleIdSchema,
  sourceId: SourceIdSchema,
  title: z.string().min(1),
  /** Chapô en texte brut (HTML retiré) ; certains flux n'en fournissent pas. */
  lead: z.string().nullable(),
  url: z.url({ protocol: /^https?$/ }),
  /** Identifiant de l'entrée dans le flux (guid RSS, ou à défaut le lien). */
  guid: z.string().min(1),
  /** Rubrique déduite du flux, de l'URL ou du titre */
  category: CategorySchema,
  publishedAt: IsoDateSchema,
  fetchedAt: IsoDateSchema,
});
export type Article = z.output<typeof ArticleSchema>;
export type ArticleJson = z.input<typeof ArticleSchema>;
