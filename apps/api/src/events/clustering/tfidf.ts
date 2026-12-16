import { tokenize } from './tokenize.js';

/** Vecteur creux : terme → poids. Normalisé (norme 1) pour que le produit scalaire soit un cosinus. */
export type SparseVector = ReadonlyMap<string, number>;

/** Texte à comparer : le titre compte double, le chapô complète. */
export interface WeightedText {
  readonly title: string;
  readonly lead: string | null;
}

const TITLE_WEIGHT = 2;
const LEAD_WEIGHT = 1;

export function termFrequencies({ title, lead }: WeightedText): Map<string, number> {
  const tf = new Map<string, number>();
  const add = (text: string, weight: number): void => {
    for (const term of tokenize(text)) tf.set(term, (tf.get(term) ?? 0) + weight);
  };
  add(title, TITLE_WEIGHT);
  if (lead !== null) add(lead, LEAD_WEIGHT);
  return tf;
}

/** IDF lissée : un terme présent partout (« France ») pèse peu, un terme rare (« Carrefour ») pèse lourd. */
export function inverseDocumentFrequencies(
  documents: readonly ReadonlyMap<string, number>[],
): (term: string) => number {
  const documentFrequency = new Map<string, number>();
  for (const tf of documents) {
    for (const term of tf.keys()) documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
  }
  const n = documents.length;
  return (term) => Math.log((1 + n) / (1 + (documentFrequency.get(term) ?? 0))) + 1;
}

export function tfidfVector(
  tf: ReadonlyMap<string, number>,
  idf: (term: string) => number,
): SparseVector {
  const vector = new Map<string, number>();
  for (const [term, count] of tf) vector.set(term, (1 + Math.log(count)) * idf(term));
  return normalize(vector);
}

export function normalize(vector: ReadonlyMap<string, number>): SparseVector {
  const norm = Math.sqrt([...vector.values()].reduce((sum, w) => sum + w * w, 0));
  if (norm === 0) return new Map();
  return new Map([...vector].map(([term, w]) => [term, w / norm]));
}

/** Cosinus de deux vecteurs normalisés : 1 = même contenu, 0 = aucun terme commun. */
export function cosine(a: SparseVector, b: SparseVector): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [term, w] of small) dot += w * (large.get(term) ?? 0);
  return dot;
}

/** Ajoute `vector` à la somme `into` (pour calculer le centre d'un groupe). */
export function addInto(into: Map<string, number>, vector: SparseVector): void {
  for (const [term, w] of vector) into.set(term, (into.get(term) ?? 0) + w);
}
