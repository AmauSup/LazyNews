/**
 * PREUVES DE TYPAGE — fichier vérifié par `pnpm typecheck`, jamais exécuté.
 *
 * Chaque ligne précédée de `// @ts-expect-error` est du code volontairement FAUX.
 * Si TypeScript l'acceptait, la compilation échouerait avec
 * « Unused '@ts-expect-error' directive » : la preuve est donc rejouée à chaque
 * typecheck, elle ne repose pas sur une simple affirmation.
 *
 * Les `expectTypeOf(...)` vérifient en plus, à la compilation, les types déduits.
 * Ce dossier est exclu d'ESLint car il contient du code faux par construction.
 */
import {
  CATEGORY_LABELS,
  IsoDateSchema,
  SourceIdSchema,
  type Article,
  type ArticleId,
  type Category,
  type FeedError,
  type Result,
  type SourceId,
  type SummaryState,
  type TodayArticle,
} from '@lazynews/shared';
import { migrate as migrateNodePg } from 'drizzle-orm/node-postgres/migrator';
import { expectTypeOf } from 'vitest';
import type { z } from 'zod';
import type { ArticlesRepository } from '../src/articles/articles.repository.js';
import type { Env } from '../src/config/env.js';
import type { DbClient } from '../src/db/client.js';
import type { EventRow } from '../src/db/schema.js';
import type { FeedReadOutcome, ParsedArticle } from '../src/feeds/feed-reader.service.js';
import type { EventSummarizer } from '../src/summaries/mistral.client.js';

// ─── 1. Types branded ────────────────────────────────────────────────────────

export function brandedIds(repo: ArticlesRepository, articleId: ArticleId, items: readonly ParsedArticle[]): void {
  // @ts-expect-error — un ArticleId n'est pas un SourceId
  void repo.insertNew(articleId, items);
  // @ts-expect-error — une chaîne brute n'est pas un SourceId, même si c'est un UUID valide
  void repo.insertNew('5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e', items);
}

// Seul le schéma zod fabrique un SourceId
expectTypeOf(SourceIdSchema.parse('5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e')).toEqualTypeOf<SourceId>();
expectTypeOf<SourceId>().not.toEqualTypeOf<ArticleId>();
expectTypeOf<SourceId>().toExtend<string>(); // reste une string à l'exécution

// ─── 2. Types déduits des schémas (z.infer / z.input / z.output) ─────────────

// Le codec de date : string sur le réseau, Date dans le code
expectTypeOf<z.input<typeof IsoDateSchema>>().toEqualTypeOf<string>();
expectTypeOf<z.output<typeof IsoDateSchema>>().toEqualTypeOf<Date>();
expectTypeOf<Article['publishedAt']>().toEqualTypeOf<Date>();
// Les variables d'environnement sont typées par le schéma : PORT est un nombre, pas une string
expectTypeOf<Env['PORT']>().toEqualTypeOf<number>();
expectTypeOf<Env['MISTRAL_API_KEY']>().toEqualTypeOf<string | undefined>();

// Un article sans `category` ne respecte plus le type déduit du schéma
type NewArticle = Omit<Article, 'id' | 'sourceId' | 'fetchedAt'>;
// @ts-expect-error — Property 'category' is missing
export const articleWithoutCategory: NewArticle = { title: 't', lead: null, url: 'https://exemple.fr', guid: 'g', publishedAt: new Date() };

// ─── 3. Result<T, E> : impossible de lire la valeur sans tester `ok` ─────────

export function resultProof(result: Result<string, FeedError>): string {
  if (Math.random() > 2) {
    // @ts-expect-error — 'value' n'existe pas sur la variante { ok: false; error }
    return result.value;
  }
  return result.ok ? result.value : result.error.code;
}

// ─── 4. Unions discriminées : les états impossibles ne compilent pas ─────────

// @ts-expect-error — un résumé « ready » sans texte n'existe pas
export const readyWithoutText: SummaryState = { status: 'ready', generatedAt: new Date() };
// @ts-expect-error — un résumé « pending » ne peut pas porter de texte
export const pendingWithText: SummaryState = { status: 'pending', text: 'Résumé' };
// @ts-expect-error — « failed » exige un nombre de tentatives
export const failedWithoutAttempts: SummaryState = { status: 'failed', reason: 'HTTP 500' };

// ─── 5. Switch exhaustif : oublier un cas est une erreur ─────────────────────

// @ts-expect-error — le cas 'failed' manque : la fonction peut ne rien renvoyer
export function incompleteLabel(state: SummaryState): string {
  switch (state.status) {
    case 'pending':
      return 'En attente';
    case 'ready':
      return state.text; // `text` n'est accessible que dans ce cas
  }
}

// ─── 6. noUncheckedIndexedAccess : un tableau peut être vide ─────────────────

export function firstTitle(list: readonly TodayArticle[]): string {
  // @ts-expect-error — list[0] est de type TodayArticle | undefined
  return list[0].title;
}

// ─── 7. exactOptionalPropertyTypes : « optionnel » ≠ « undefined » ───────────

// @ts-expect-error — headline est optionnelle dans Partial<…>, mais undefined n'est pas une valeur permise
export const explicitUndefined: Partial<Omit<EventRow, 'id'>> = { headline: undefined };

// ─── 8. unknown : rien n'est lisible avant validation ────────────────────────

export function readUnknown(json: unknown): unknown {
  // @ts-expect-error — on ne peut pas lire une propriété sur unknown
  return json.title;
}

// ─── 9. satisfies : un libellé oublié est détecté ────────────────────────────

export const incompleteLabels = {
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
  // @ts-expect-error — il manque le libellé de 'autre'
} satisfies Record<Category, string>;

expectTypeOf(CATEGORY_LABELS.politique).toEqualTypeOf<'Politique'>(); // as const garde le littéral

// ─── 10. readonly : les résultats ne sont pas modifiables ────────────────────

export function readonlyProof(outcome: FeedReadOutcome, article: ParsedArticle): void {
  // @ts-expect-error — articles est un readonly ParsedArticle[]
  outcome.articles.push(article);
}

// ─── 11. Valeur nullable injectée : impossible d'oublier l'absence de clé ────

export function withoutKey(mistral: EventSummarizer | null): void {
  // @ts-expect-error — mistral peut être null (pas de MISTRAL_API_KEY)
  void mistral.summarizeEvent([]);
}

// ─── 12. DbClient : le type commun ne suffit pas au migrateur ───────────────

export async function commonTypeIsNotEnough(client: DbClient): Promise<void> {
  // @ts-expect-error — `db` (type commun aux deux pilotes) n'est pas un NodePgDatabase : il faut `native`
  await migrateNodePg(client.db, { migrationsFolder: 'drizzle' });
  if (client.driver === 'node-postgres') {
    await migrateNodePg(client.native, { migrationsFolder: 'drizzle' }); // ✓ native, rétréci par le discriminant
  }
}
