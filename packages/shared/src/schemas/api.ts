import { z } from 'zod';
import { SourceIdSchema } from '../brand.js';
import { IsoDateSchema } from '../date.js';
import { FeedErrorSchema } from './feed.js';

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
