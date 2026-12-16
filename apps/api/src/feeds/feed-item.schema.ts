import { z } from 'zod';

/**
 * Forme attendue d'une entrée produite par rss-parser.
 * Les typings de la bibliothèque promettent des `string`, mais rien ne le
 * garantit à l'exécution (un flux peut contenir n'importe quoi) : on traite
 * donc chaque entrée comme `unknown` et on la valide ici.
 */
export const FeedItemSchema = z.object({
  title: z.string().trim().min(1),
  link: z.url({ protocol: /^https?$/ }),
  guid: z.string().trim().min(1).optional(),
  /** Date normalisée par rss-parser à partir de pubDate (RSS) ou updated (Atom). */
  isoDate: z.iso.datetime({ offset: true }).optional(),
  /** Description (RSS) ou contenu (Atom), souvent en HTML. */
  content: z.string().optional(),
  summary: z.string().optional(),
  /** <category> : chaîne, ou objet { _: "texte" } quand la balise a des attributs */
  categories: z
    .array(z.union([z.string(), z.object({ _: z.string() }).transform((tag) => tag._)]))
    .optional()
    .default([]),
});
export type FeedItem = z.infer<typeof FeedItemSchema>;
