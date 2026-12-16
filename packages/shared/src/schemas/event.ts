import { z } from 'zod';
import { EventIdSchema } from '../brand.js';
import { IsoDateSchema } from '../date.js';
import { TodayArticleSchema } from './api.js';
import { CategorySchema } from './category.js';
import { SourceSummarySchema } from './source.js';
import { SummaryStateSchema } from './summary.js';

/**
 * Un événement : plusieurs articles (souvent de médias différents) qui
 * parlent du même sujet, affichés sur une seule carte.
 */
export const TodayEventSchema = z.object({
  id: EventIdSchema,
  /** Titre proposé par Mistral, sinon celui de l'article le plus représentatif */
  title: z.string().min(1),
  /** Chapô de l'article le plus représentatif du sujet */
  lead: z.string().nullable(),
  /** Rubrique majoritaire parmi les articles du sujet */
  category: CategorySchema,
  lastPublishedAt: IsoDateSchema,
  /** Médias distincts qui couvrent le sujet */
  sources: z.array(SourceSummarySchema).min(1),
  /** Articles du sujet, du plus récent au plus ancien */
  articles: z.array(TodayArticleSchema).min(1),
  /** null : pas de résumé prévu (sujet couvert par un seul média) */
  summary: SummaryStateSchema.nullable(),
});
export type TodayEvent = z.output<typeof TodayEventSchema>;

/** GET /events/today */
export const TodayEventsResponseSchema = z.object({
  since: IsoDateSchema,
  /** false : aucune clé Mistral côté serveur, les résumés "pending" ne seront jamais générés */
  summariesEnabled: z.boolean(),
  events: z.array(TodayEventSchema),
});
export type TodayEventsResponse = z.output<typeof TodayEventsResponseSchema>;
export type TodayEventsResponseJson = z.input<typeof TodayEventsResponseSchema>;
