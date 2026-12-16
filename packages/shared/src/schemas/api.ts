import { z } from 'zod';
import { SourceIdSchema } from '../brand.js';
import { IsoDateSchema } from '../date.js';
import { ArticleSchema } from './article.js';
import { FeedErrorSchema } from './feed.js';
import { SourceSummarySchema } from './source.js';

/**
 * Schémas des réponses HTTP de l'API.
 * L'API encode sa réponse avec ces schémas avant de l'envoyer,
 * et l'appli décode ce qu'elle reçoit avec les mêmes schémas.
 */

/** GET /health */
export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  uptimeSeconds: z.number().nonnegative(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/** Bilan de lecture d'un média : union discriminée sur `status`. */
export const SourceIngestReportSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('success'),
    sourceId: SourceIdSchema,
    sourceName: z.string(),
    /** Entrées valides trouvées dans le flux */
    found: z.number().int().nonnegative(),
    /** Nouveaux articles enregistrés (les doublons sont ignorés) */
    inserted: z.number().int().nonnegative(),
    /** Entrées écartées (sans date, ou invalides) */
    rejected: z.number().int().nonnegative(),
  }),
  z.object({
    status: z.literal('failure'),
    sourceId: SourceIdSchema,
    sourceName: z.string(),
    error: FeedErrorSchema,
  }),
]);
export type SourceIngestReport = z.output<typeof SourceIngestReportSchema>;

/** POST /ingest */
export const IngestResponseSchema = z.object({
  startedAt: IsoDateSchema,
  finishedAt: IsoDateSchema,
  sources: z.array(SourceIngestReportSchema),
  /** Regroupement des nouveaux articles en événements */
  clustering: z.object({
    assigned: z.number().int().nonnegative(),
    eventsCreated: z.number().int().nonnegative(),
  }),
});
export type IngestResponse = z.output<typeof IngestResponseSchema>;
export type IngestResponseJson = z.input<typeof IngestResponseSchema>;

/** Corps (optionnel) de POST /ingest : limiter la lecture à certains médias. */
export const IngestRequestSchema = z
  .object({
    sourceIds: z.array(SourceIdSchema).min(1).optional(),
  })
  // Requête sans corps → objet vide → toutes les sources actives
  .default({});
export type IngestRequest = z.output<typeof IngestRequestSchema>;

/**
 * Article tel que l'affiche l'appli : on retire les champs internes
 * (guid, date de récupération) et on embarque le nom du média.
 * Construit à partir d'ArticleSchema : aucun champ n'est redéclaré.
 */
export const TodayArticleSchema = ArticleSchema.omit({
  sourceId: true,
  guid: true,
  fetchedAt: true,
}).extend({
  source: SourceSummarySchema,
});
export type TodayArticle = z.output<typeof TodayArticleSchema>;

/** GET /articles/today : articles des dernières 24 h, du plus récent au plus ancien. */
export const TodayArticlesResponseSchema = z.object({
  since: IsoDateSchema,
  articles: z.array(TodayArticleSchema),
});
export type TodayArticlesResponse = z.output<typeof TodayArticlesResponseSchema>;
export type TodayArticlesResponseJson = z.input<typeof TodayArticlesResponseSchema>;

/** GET /summaries/usage : consommation Mistral du jour (UTC). */
export const MistralUsageResponseSchema = z.object({
  enabled: z.boolean(),
  model: z.string(),
  day: z.iso.date(),
  calls: z.number().int().nonnegative(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  dailyTokenBudget: z.number().int().positive(),
  /** Estimation en dollars, aux tarifs publics de mistral-small (0,15 $/M en entrée, 0,60 $/M en sortie) */
  estimatedCostUsd: z.number().nonnegative(),
});
export type MistralUsageResponse = z.infer<typeof MistralUsageResponseSchema>;
