import { z } from 'zod';

/** Rubriques utilisées pour trier les sujets (tuple `as const` : réutilisé par pgEnum). */
export const CATEGORIES = [
  'politique',
  'international',
  'economie',
  'societe',
  'culture',
  'sport',
  'sciences-tech',
  'sante',
  'environnement',
  'opinion',
  'autre',
] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

/**
 * Libellés affichés dans l'appli. `satisfies Record<Category, string>` :
 * ajouter une catégorie sans son libellé est une erreur de compilation.
 */
export const CATEGORY_LABELS = {
  politique: 'Politique',
  international: 'International',
  economie: 'Économie',
  societe: 'Société',
  culture: 'Culture',
  sport: 'Sport',
  'sciences-tech': 'Sciences & tech',
  sante: 'Santé',
  environnement: 'Environnement',
  opinion: 'Chroniques & idées',
  autre: 'Autre',
} as const satisfies Record<Category, string>;
