import type { Category } from '@lazynews/shared';

/**
 * Classe un article dans une rubrique, sans appel externe :
 * 1. balises <category> du flux (20 Minutes, RFI…), dans l'ordre ;
 * 2. rubriques présentes dans l'URL (/politique/, /international/amerique/…) ;
 * 3. mots-clés du titre, en dernier recours.
 * La première correspondance l'emporte ; sinon « autre ».
 */
export interface CategorizeInput {
  readonly url: string;
  readonly title: string;
  readonly rssCategories: readonly string[];
}

/** Terme normalisé (minuscules, sans accents, tirets) → rubrique. */
const TERMS: Readonly<Record<string, Category>> = {
  // politique
  politique: 'politique', 'election-presidentielle-2027': 'politique', elections: 'politique',
  presidentielle: 'politique', gouvernement: 'politique', parlement: 'politique',
  // international
  international: 'international', monde: 'international', europe: 'international',
  afrique: 'international', ameriques: 'international', amerique: 'international',
  'asie-pacifique': 'international', asie: 'international', 'moyen-orient': 'international',
  'etats-unis': 'international', ukraine: 'international', russie: 'international',
  'reportage-international': 'international',
  // économie
  economie: 'economie', eco: 'economie', entreprises: 'economie', conso: 'economie',
  emploi: 'economie', argent: 'economie', 'economie-francaise': 'economie', energie: 'economie',
  // société
  societe: 'societe', justice: 'societe', 'police-justice': 'societe', 'faits-divers': 'societe',
  education: 'societe', immigration: 'societe',
  // culture
  culture: 'culture', cinema: 'culture', musique: 'culture', livres: 'culture', series: 'culture',
  'arts-et-scenes': 'culture', 'm-styles': 'culture', 'm-le-mag': 'culture', people: 'culture',
  'arts-plastiques': 'culture', medias: 'culture',
  // sport
  sport: 'sport', sports: 'sport', football: 'sport', rugby: 'sport', tennis: 'sport',
  cyclisme: 'sport', basket: 'sport', 'jeux-olympiques': 'sport', 'ligue-1': 'sport',
  // sciences & tech
  sciences: 'sciences-tech', science: 'sciences-tech', 'sciences-et-techno': 'sciences-tech',
  technologies: 'sciences-tech', tech: 'sciences-tech', 'high-tech': 'sciences-tech',
  pixels: 'sciences-tech', numerique: 'sciences-tech', connaissances: 'sciences-tech',
  espace: 'sciences-tech', 'intelligence-artificielle': 'sciences-tech',
  // santé
  sante: 'sante', medecine: 'sante',
  // environnement
  environnement: 'environnement', planete: 'environnement', climat: 'environnement',
  biodiversite: 'environnement', ecologie: 'environnement', meteo: 'environnement',
  // opinion : idées, chroniques, émissions
  idees: 'opinion', 'idees-et-debats': 'opinion', opinions: 'opinion', tribunes: 'opinion',
  editorial: 'opinion', chroniques: 'opinion', podcasts: 'opinion', emissions: 'opinion',
};

/** Mots du titre qui trahissent une rubrique (dernier recours, volontairement court). */
const TITLE_KEYWORDS: readonly (readonly [RegExp, Category])[] = [
  [/\b(presidentielle|assemblee|senat|gouvernement|ministre|depute|motion de censure|premier ministre)\b/, 'politique'],
  [/\b(football|ligue des champions|psg|rugby|tennis|jo |jeux olympiques|coupe du monde|match)\b/, 'sport'],
  [/\b(guerre|ukraine|gaza|israel|trump|poutine|zelensky|g20|otan|onu)\b/, 'international'],
  [/\b(inflation|bourse|croissance|chomage|budget|impots?|salaires?|entreprise)\b/, 'economie'],
  [/\b(climat|biodiversite|pollution|secheresse|canicule|cop\d+)\b/, 'environnement'],
  [/\b(hopital|vaccin|epidemie|cancer|sante)\b/, 'sante'],
  [/\b(intelligence artificielle|ia|nvidia|apple|google|spatial|satellite|chercheurs?)\b/, 'sciences-tech'],
  [/\b(film|cinema|album|concert|exposition|festival|roman)\b/, 'culture'],
  [/\b(chronique|edito|billet|podcast|la revue de presse)\b/, 'opinion'],
];

export function normalizeTerm(term: string): string {
  return term
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[\s']+/g, '-');
}

export function categorize({ url, title, rssCategories }: CategorizeInput): Category {
  for (const tag of rssCategories) {
    const category = TERMS[normalizeTerm(tag)];
    if (category !== undefined) return category;
  }
  for (const segment of urlSegments(url)) {
    const category = TERMS[normalizeTerm(segment)];
    if (category !== undefined) return category;
  }
  const normalizedTitle = ` ${normalizeTerm(title).replace(/-/g, ' ')} `;
  for (const [pattern, category] of TITLE_KEYWORDS) {
    if (pattern.test(normalizedTitle)) return category;
  }
  return 'autre';
}

function urlSegments(url: string): string[] {
  try {
    return new URL(url).pathname
      .split('/')
      .map((segment) => decodeURIComponent(segment))
      .filter((segment) => segment.length > 0 && segment.length < 40);
  } catch {
    return [];
  }
}
