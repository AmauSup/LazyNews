import { z } from 'zod';

/**
 * Identifiants « branded » : à l'exécution ce sont de simples chaînes UUID,
 * mais pour le compilateur un SourceId et un ArticleId sont deux types
 * différents. Impossible de passer l'un à la place de l'autre, ni de passer
 * une chaîne quelconque sans l'avoir validée par le schéma.
 */
export const SourceIdSchema = z.uuid().brand<'SourceId'>();
export type SourceId = z.infer<typeof SourceIdSchema>;

export const ArticleIdSchema = z.uuid().brand<'ArticleId'>();
export type ArticleId = z.infer<typeof ArticleIdSchema>;

export const EventIdSchema = z.uuid().brand<'EventId'>();
export type EventId = z.infer<typeof EventIdSchema>;
