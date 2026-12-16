/**
 * ════════════════════════════════════════════════════════════════════════════
 *  LE COURS TYPESCRIPT APPLIQUÉ À LAZYNEWS — toutes les notions, dans l'ordre
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Ce fichier regroupe, en un seul endroit, chaque notion du cours avec un
 * exemple tiré du projet et une explication courte. Il est vérifié par le
 * compilateur comme le reste du code (`pnpm typecheck`).
 *
 * Pour chaque notion : 1) ce que c'est, 2) l'exemple, 3) où c'est utilisé
 * « pour de vrai » dans le projet.
 */

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 3 — À QUOI SERT TYPESCRIPT : DÉTECTER AVANT D'EXÉCUTER
// ─────────────────────────────────────────────────────────────────────────────
// En JavaScript, add(10, "5") renvoie "105" sans prévenir.
// En TypeScript, on déclare le type des paramètres : l'erreur apparaît dans
// l'éditeur, avant même de lancer le programme.

export function add(a: number, b: number): number {
  return a + b;
}
// add(10, '5');  ✗ Argument of type 'string' is not assignable to parameter of type 'number'.

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 4 — TYPES PRIMITIFS : la nature d'une valeur
// ─────────────────────────────────────────────────────────────────────────────
// string (texte), number (nombre), boolean (vrai/faux).
// On les écrit surtout sur les PARAMÈTRES et les RETOURS de fonctions :

export function describeMedia(name: string, port: number, isActive: boolean): string {
  return `${name} (port ${port}) ${isActive ? 'actif' : 'inactif'}`;
}

// INFÉRENCE : pour une variable, inutile d'écrire le type, TypeScript le DÉDUIT.
// Écrire `const mediaName: string = 'Le Monde'` est même signalé comme superflu par ESLint.
export const mediaName = 'Le Monde'; // TypeScript sait que c'est une string
export const port = 3000; //            … un number
export const isActive = true; //        … un boolean
// Dans le projet : le port de l'API est un number (apps/api/src/config/env.ts, ligne 14).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 4 — TYPES STRUCTURÉS : organiser plusieurs valeurs
// ─────────────────────────────────────────────────────────────────────────────
// Objet : des propriétés nommées. Tableau : une collection de valeurs du même type.

export const source: { id: string; name: string } = { id: 'a1', name: 'RFI' };
export const mediaNames: string[] = ['Le Monde', 'RFI', 'Libération'];
// Dans le projet : un sujet contient un tableau d'articles (packages/shared/src/schemas/event.ts, ligne 25).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 4 — UNION ( | ) : accepter AU MOINS UN des types
// ─────────────────────────────────────────────────────────────────────────────
// Le chapô d'un article est un texte… ou rien, car certains flux n'en ont pas.

export type Lead = string | null;
export const leadWithText: Lead = 'Le G20 s’est achevé mardi…';
export const leadWithout: Lead = null;
// Dans le projet : `lead: z.string().nullable()` (packages/shared/src/schemas/article.ts, ligne 12).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 4 — INTERSECTION ( & ) : respecter LES DEUX types à la fois
// ─────────────────────────────────────────────────────────────────────────────
// Un élément de la liste des médias = les infos du média ET un nombre calculé.

interface MediaInfo {
  id: string;
  name: string;
}
interface MediaStats {
  articlesLast24h: number;
}
// Pour combiner, on utilise un alias `type` avec & (une interface ne peut pas écrire « & »)
export type MediaWithStats = MediaInfo & MediaStats;

export const withStats: MediaWithStats = { id: 'a1', name: 'RFI', articlesLast24h: 24 };
// Dans le projet : SourceWithStats (apps/api/src/sources/sources.repository.ts, ligne 25).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 4 — TYPES LITTÉRAUX : restreindre à des valeurs précises
// ─────────────────────────────────────────────────────────────────────────────
// Pas « n'importe quelle chaîne », mais seulement ces valeurs-là.

export type FeedErrorCode = 'FEED_UNREACHABLE' | 'INVALID_XML' | 'MISSING_DATE';
export type HttpStatus = 200 | 404 | 500;

export const code: FeedErrorCode = 'INVALID_XML';
// const wrong: FeedErrorCode = 'INVALID_XLM';  ✗ faute de frappe détectée
// Dans le projet : les erreurs de lecture d'un flux (packages/shared/src/schemas/feed.ts, ligne 9).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 5 — TYPE ALIAS : donner un nom à un type
// ─────────────────────────────────────────────────────────────────────────────
// `type` nomme n'importe quel type (union, littéraux…). Déclaration FERMÉE :
// on ne peut pas redéclarer le même nom pour le compléter.

export type ID = number | string;
export type Status = 'open' | 'closed';
// Dans le projet : Result<T, E> est un alias (packages/shared/src/result.ts, ligne 7).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 5 — INTERFACE : un contrat métier, extensible
// ─────────────────────────────────────────────────────────────────────────────
// `interface` décrit la forme d'un objet. On peut l'ÉTENDRE avec `extends`.

export interface Media {
  id: ID;
  name: string;
}

export interface PremiumMedia extends Media {
  paywall: boolean; // a tout ce qu'a Media, plus ce champ
}

export const lemonde: PremiumMedia = { id: 1, name: 'Le Monde', paywall: true };
// Dans le projet :
//  - extends    : EventForSummary extends SummaryCandidate (apps/api/src/events/events.repository.ts, ligne 22)
//  - implements : MistralClient implements EventSummarizer (apps/api/src/summaries/mistral.client.ts, ligne 134)

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 5 — INTERFACE : déclaration OUVERTE (fusion)
// ─────────────────────────────────────────────────────────────────────────────
// Deux interfaces de même nom FUSIONNENT : la seconde complète la première.
// (Impossible avec `type`, qui est fermé.)

export interface Article {
  title: string;
}
export interface Article {
  url: string; // s'ajoute à la déclaration précédente
}

export const article: Article = { title: 'Hommage à Ginette Kolinka', url: 'https://exemple.fr' };
// Dans le projet : on complète l'interface ProcessEnv de Node (apps/mobile/src/env.d.ts, ligne 4).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 6 — ANY : aucun contrôle (INTERDIT dans le projet)
// ─────────────────────────────────────────────────────────────────────────────
//   const x: any = 42;
//   x.toUpperCase();   → TypeScript ne dit rien… et ça plante à l'exécution.
// Dans le projet : `any` est interdit par ESLint (eslint.config.mjs, ligne 33).
// Il n'y en a aucun dans le code.

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 6 — UNKNOWN : vérifier avant d'utiliser
// ─────────────────────────────────────────────────────────────────────────────
// La valeur peut être de n'importe quel type : TypeScript INTERDIT de s'en
// servir tant qu'on n'a pas vérifié ce que c'est.

export function shout(x: unknown): string {
  // x.toUpperCase();  ✗ 'x' is of type 'unknown'
  if (typeof x === 'string') {
    return x.toUpperCase(); // ✓ ici TypeScript sait que x est une string
  }
  return '';
}
// Dans le projet : chaque article d'un flux RSS arrive en unknown, puis est
// vérifié par zod (apps/api/src/feeds/feed-reader.service.ts, ligne 80).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 6 — NEVER : aucune valeur n'est possible
// ─────────────────────────────────────────────────────────────────────────────
// Quand tous les cas d'une union sont traités, il ne reste rien : `never`.
// On s'en sert pour être sûr de n'avoir oublié aucun cas.

export function assertNeverExample(value: never): never {
  throw new Error(`Cas non traité : ${String(value)}`);
}

export function check(status: Status): string {
  switch (status) {
    case 'open':
      return 'Ouvert';
    case 'closed':
      return 'Fermé';
    default:
      // Ici status est de type never. Si on ajoute 'archived' à Status sans le
      // traiter, cette ligne ne compile plus : l'oubli est détecté.
      return assertNeverExample(status);
  }
}
// Dans le projet : assertNever (packages/shared/src/assert-never.ts, ligne 9),
// utilisé dans apps/api/src/sources/sources.controller.ts (ligne 95).

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 7 — GÉNÉRIQUES : une logique, plusieurs types
// ─────────────────────────────────────────────────────────────────────────────
// <T> est un « type en paramètre ». On écrit le contrat UNE fois et on
// l'utilise pour des données différentes sans perdre leur typage.

export interface Repository<T> {
  findAll(): Promise<T[]>;
  findById(id: string): Promise<T | null>;
}

export interface Ticket {
  id: string;
  subject: string;
}
export type TicketRepository = Repository<Ticket>; // findAll() renvoie Promise<Ticket[]>
export type MediaRepository = Repository<Media>; //  findAll() renvoie Promise<Media[]>

// Un autre générique : une fonction qui renvoie le premier élément d'une liste.
export function first<T>(list: readonly T[]): T | undefined {
  return list[0];
}
// first(['a', 'b'])  → string | undefined
// first([1, 2])      → number | undefined
// Dans le projet :
//  - Repository<T, TId> (apps/api/src/common/repository.ts, ligne 6),
//    implémenté par SourcesRepository (apps/api/src/sources/sources.repository.ts, ligne 33)
//  - Result<T, E> (packages/shared/src/result.ts, ligne 7)

// ─────────────────────────────────────────────────────────────────────────────
// DIAPO 8 — UNE SEULE SOURCE DE VÉRITÉ : Omit, Partial, Pick
// ─────────────────────────────────────────────────────────────────────────────
// On part d'UN modèle et on en DÉRIVE les autres types, sans réécrire les champs.
// Si le modèle change, tous les types dérivés changent avec lui.

export interface User {
  id: string;
  name: string;
  email: string;
}

/** OMIT : tout SAUF id (l'id est généré par le back) → { name; email } */
export type CreateUser = Omit<User, 'id'>;

/** PARTIAL : tous les champs deviennent facultatifs → { id?; name?; email? } */
export type UpdateUser = Partial<User>;

/** PICK : SEULEMENT id et name (l'email est exclu) → { id; name } */
export type PublicUser = Pick<User, 'id' | 'name'>;

export const newUser: CreateUser = { name: 'Kenan', email: 'k@exemple.fr' };
export const changes: UpdateUser = { email: 'nouveau@exemple.fr' }; // on n'envoie que ce qui change
export const publicUser: PublicUser = { id: 'u1', name: 'Kenan' };

// Dans le projet, la même chose avec les médias (apps/api/src/sources/sources.repository.ts) :
//  - ligne 13 : SourceWrite     = Omit<NewSourceRow, 'id' | 'createdAt'>  → pour créer
//  - ligne 19 : SourcePatch     = Partial<SourceWrite>                    → pour modifier
//  - ligne 25 : SourceWithStats = Pick<SourceRow, 'id' | 'name' | 'isActive'> & {…} → pour la liste
// et leurs équivalents qui VALIDENT aussi les données reçues (packages/shared/src/dto/source.dto.ts) :
//  - ligne 20 : SourceSchema.omit(…)   - ligne 35 : .partial()   - ligne 55 : SourceSchema.pick(…)
