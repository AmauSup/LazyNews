import { z } from 'zod';

/**
 * Erreurs typées de la lecture d'un flux.
 * - FEED_UNREACHABLE : le flux n'a pas pu être téléchargé (réseau, HTTP ≠ 2xx, délai)
 * - INVALID_XML      : le contenu n'est pas un flux RSS/Atom lisible
 * - MISSING_DATE     : une entrée n'a pas de date de publication exploitable
 */
export const FeedErrorCodeSchema = z.enum(['FEED_UNREACHABLE', 'INVALID_XML', 'MISSING_DATE']);
export type FeedErrorCode = z.infer<typeof FeedErrorCodeSchema>;

/** Erreur qui fait échouer la lecture du flux entier (MISSING_DATE ne concerne qu'une entrée). */
export const FeedErrorSchema = z.object({
  code: FeedErrorCodeSchema.extract(['FEED_UNREACHABLE', 'INVALID_XML']),
  message: z.string(),
});
export type FeedError = z.infer<typeof FeedErrorSchema>;

/**
 * Raison pour laquelle une entrée du flux est écartée (le flux reste lisible).
 * INVALID_ENTRY : titre ou lien absent ou invalide.
 */
export const ItemRejectionReasonSchema = z.enum([
  FeedErrorCodeSchema.enum.MISSING_DATE,
  'INVALID_ENTRY',
]);
export type ItemRejectionReason = z.infer<typeof ItemRejectionReasonSchema>;
