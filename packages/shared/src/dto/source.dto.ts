import { z } from 'zod';
import { IsoDateSchema } from '../date.js';
import { SourceSchema } from '../schemas/source.js';

/*
 * DTO (Data Transfer Objects) des médias.
 * - DTO d'entrée (input)  : ce que le client a le droit d'envoyer ;
 * - DTO de sortie         : ce que l'API renvoie (produit par un presenter côté API).
 * Tous sont dérivés de SourceSchema : aucun champ n'est redéclaré.
 * Les méthodes zod .omit() / .partial() / .pick() sont l'équivalent, validé à
 * l'exécution, des types utilitaires TypeScript Omit / Partial / Pick.
 */

// ─── DTO d'entrée ────────────────────────────────────────────────────────────

/**
 * Champs qu'un client peut fournir : tout sauf ce que le serveur décide lui-même.
 * OMIT : l'identifiant et la date de création sont attribués par la base.
 */
const SourceInputFieldsSchema = SourceSchema.omit({ id: true, createdAt: true });

/** POST /sources — `isActive` est facultatif (actif par défaut). */
export const CreateSourceInputSchema = SourceInputFieldsSchema.extend({
  isActive: z.boolean().default(true),
})
  // strict : un champ inconnu (ex. `id`, `createdAt`) est refusé au lieu d'être ignoré
  .strict();
/** Type déduit : Omit<Source, 'id' | 'createdAt'> (avec isActive facultatif en entrée). */
export type CreateSourceInput = z.output<typeof CreateSourceInputSchema>;

/**
 * PATCH /sources/:id — PARTIAL : chaque champ devient facultatif,
 * on n'envoie que ce qui change. Un corps vide est refusé.
 */
export const UpdateSourceInputSchema = SourceInputFieldsSchema.partial()
  .strict()
  .refine(
  (patch) => Object.values(patch).some((value) => value !== undefined),
  { error: 'Au moins un champ à modifier est requis' },
);
/** Type déduit : Partial<Omit<Source, 'id' | 'createdAt'>>. */
export type UpdateSourceInput = z.output<typeof UpdateSourceInputSchema>;

// ─── DTO de sortie ───────────────────────────────────────────────────────────

/** Réponse détaillée d'un média (POST, PATCH). */
export const SourceResponseSchema = SourceSchema;
export type SourceResponse = z.output<typeof SourceResponseSchema>;
export type SourceResponseJson = z.input<typeof SourceResponseSchema>;

/**
 * Élément de la liste GET /sources.
 * PICK : seuls les champs utiles à une liste, plus une statistique calculée.
 */
export const SourceListItemSchema = SourceSchema.pick({ id: true, name: true, isActive: true }).extend({
  /** Articles publiés par ce média dans les dernières 24 h */
  articlesLast24h: z.number().int().nonnegative(),
});
export type SourceListItem = z.output<typeof SourceListItemSchema>;

/** GET /sources */
export const SourceListResponseSchema = z.object({
  since: IsoDateSchema,
  sources: z.array(SourceListItemSchema),
});
export type SourceListResponse = z.output<typeof SourceListResponseSchema>;
export type SourceListResponseJson = z.input<typeof SourceListResponseSchema>;
