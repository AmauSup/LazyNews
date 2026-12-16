# LazyNews

LazyNews rassemble l'actualité de médias fiables à partir de leurs flux RSS, dans une appli Android et web.
Les articles qui parlent du même événement sont regroupés sur une seule carte (« Le Monde, RFI et Libération en parlent »), puis résumés par Mistral.

```
flux RSS ──► lecture + validation ──► articles ──► regroupement (TF-IDF) ──► sujets ──► résumé (Mistral) ──► appli
             toutes les 30 min        (sans doublon)   local, instantané                   en arrière-plan
```

| Dossier           | Rôle                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------ |
| `apps/api`        | API NestJS : lecture des flux, PostgreSQL (Drizzle), routes HTTP                     |
| `apps/mobile`     | Appli Expo / React Native (Android + web)                                            |
| `packages/shared` | Schémas zod et types partagés entre l'API et l'appli (aucune dépendance Node)        |

## Lancer le projet en 3 commandes

Prérequis : Node.js ≥ 22.12, Docker, et pnpm (`corepack enable` suffit).

```bash
pnpm install      # dépendances de tout le monorepo
pnpm bootstrap    # .env, PostgreSQL (Docker), build, migrations, 5 médias
pnpm dev          # API sur http://localhost:3000 + appli web sur http://localhost:8081
```

Au premier lancement la base est vide. La lecture des flux tourne toutes les 30 minutes ; pour la déclencher tout de suite :

```bash
pnpm ingest       # dans un 2ᵉ terminal, pendant que « pnpm dev » tourne
```

**Résumés Mistral** : renseigner `MISTRAL_API_KEY` dans `.env` (clé sur https://console.mistral.ai), puis relancer l'API. Sans clé, tout fonctionne sauf les résumés : les cartes affichent le chapô de l'article le plus représentatif. La consommation du jour est visible sur `GET /summaries/usage` (appels, tokens, coût estimé), et `MISTRAL_DAILY_TOKEN_BUDGET` plafonne les tokens par jour.

### Rubriques

Chaque article est classé dans une rubrique : politique, international, économie, société, culture, sport, sciences & tech, santé, environnement, chroniques & idées, ou autre ([categorize.ts](apps/api/src/feeds/categorize.ts)). Le classement utilise, dans cet ordre, les balises `<category>` du flux (20 Minutes, RFI, franceinfo), la rubrique présente dans l'URL (`/politique/`, `/international/amerique/`, `/idees/`), puis des mots-clés du titre.

Un sujet prend la rubrique majoritaire de ses articles, sans compter les chroniques : un sujet politique commenté par des chroniqueurs reste un sujet politique. Les émissions et chroniques (le flux France Inter n'a que des podcasts) sont rangées dans « Chroniques & idées », qui n'apparaît pas dans « À la une ».

### Regroupement et résumés

- **Regroupement** ([plan-clustering.ts](apps/api/src/events/clustering/plan-clustering.ts)) : après chaque lecture, chaque nouvel article est comparé aux sujets des dernières 48 h. La comparaison est une similarité cosinus TF-IDF sur le titre (poids double) et le chapô, après suppression des accents, des mots vides et des années, et réduction des mots à leur racine. Au-dessus du seuil (0,2), l'article rejoint le sujet le plus proche ; sinon il crée un nouveau sujet. Le calcul est local, gratuit et déterministe.
- **Réglage du seuil** : `pnpm --filter @lazynews/api events:preview 0.25` affiche les regroupements obtenus sur les articles en base, sans rien écrire.
- **Résumés** ([summary.service.ts](apps/api/src/summaries/summary.service.ts)) : seuls les sujets couverts par **au moins 2 médias** sont résumés, au plus 10 par passage. Un résumé est régénéré quand le sujet reçoit de nouveaux articles. Une génération ratée est retentée jusqu'à 3 fois. Sur une erreur HTTP 429 (limite de débit), le passage s'arrête sans compter d'échec pour le sujet, qui sera repris au passage suivant. Mistral propose aussi un titre neutre (`headline`), affiché à la place du titre provisoire.
- **Article représentatif** : en attendant le résumé, la carte affiche le titre et le chapô de l'article le plus proche du centre du sujet. Les articles qui ont un chapô sont préférés, et les « EN DIRECT » écartés.

### Autres commandes

| Commande                                   | Effet                                                      |
| ------------------------------------------ | ---------------------------------------------------------- |
| `pnpm test`                                | Tests Vitest (API + appli) ; nécessite Postgres lancé      |
| `pnpm lint` / `pnpm typecheck`             | ESLint strict / vérification TypeScript de tout le monorepo |
| `pnpm db:generate`                         | Génère une migration après modification du schéma Drizzle  |
| `pnpm --filter @lazynews/mobile android`   | Lance l'appli sur un émulateur Android / Expo Go            |

Sur un téléphone physique, indiquer l'adresse de l'API : `EXPO_PUBLIC_API_URL=http://<ip-du-pc>:3000`.

### Routes

| Route                  | Description                                                                   |
| ---------------------- | ----------------------------------------------------------------------------- |
| `GET /health`          | État de l'API                                                                 |
| `POST /ingest`         | Lit les flux, regroupe, lance les résumés. Corps optionnel : `{ "sourceIds": ["<uuid>", …] }` |
| `GET /events/today`    | Sujets des dernières 24 h (les plus couverts d'abord), avec articles et résumé |
| `GET /articles/today`  | Articles des dernières 24 h, du plus récent au plus ancien                    |
| `GET /sources`         | Médias, avec leur nombre d'articles des dernières 24 h                       |
| `GET /sources/:id`     | Détail d'un média (404 s'il n'existe pas)                                   |
| `POST /sources`        | Ajoute un média : `{ "name", "feedUrl", "isActive"? }` (409 si l'URL existe déjà) |
| `PATCH /sources/:id`   | Modifie un média : seulement les champs envoyés (404 s'il n'existe pas)       |
| `GET /summaries/usage` | Consommation Mistral du jour : appels, tokens, budget, coût estimé            |

### Neon

Seule la variable `DATABASE_URL` change : coller l'URL fournie par Neon, puis lancer `pnpm db:migrate` et `pnpm db:seed`.

Pour un hôte `*.neon.tech`, l'API utilise automatiquement le pilote Neon par **WebSocket sur le port 443** à la place de la connexion TCP sur le port 5432. Elle fonctionne donc aussi sur les réseaux où le port 5432 est bloqué, comme celui de l'école. En local (Docker), elle utilise `node-postgres`. Les tests utilisent toujours la base Docker `lazynews_test` (`TEST_DATABASE_URL`).

## Base de données

```
sources                          articles                                   events
─────────────────────────        ──────────────────────────────────         ──────────────────────────────────────────
id          uuid  PK   ◄───┐     id            uuid  PK  ◄──────────┐  ┌──► id                        uuid  PK
name        text           └──── source_id     uuid  FK (cascade)   │  │    title                     text (provisoire)
feed_url    text  UNIQUE         event_id      uuid  FK NULL ───────┼──┘    headline                  text NULL (Mistral)
is_active   boolean              title         text                 └────── representative_article_id uuid FK NULL
created_at  timestamptz          lead          text  NULL                   created_at                timestamptz
                                 category      enum (11 rubriques)          last_published_at         timestamptz
                                 url           text                         summary_status            enum pending|ready|failed
                                 guid          text                         summary_text              text NULL
                                 published_at  timestamptz (index)          summary_generated_at      timestamptz NULL
                                 fetched_at    timestamptz                  summary_failure_reason    text NULL
                                 UNIQUE (source_id, guid)                   summary_attempts          int
                                                                            summarized_article_count  int
mistral_usage                                                               CHECK ready  ⇒ text et generated_at
─────────────────────────────                                               CHECK failed ⇒ reason et attempts > 0
id, event_id (FK NULL), model, prompt_tokens, completion_tokens, created_at
```

---

## Typage

Objectif : **tout ce qui vient de l'extérieur est validé, tout le reste est prouvé par le compilateur.**
Chaque type est écrit une seule fois, généralement sous forme de schéma zod, et tous les autres en sont déduits.

### 1. Un tsconfig strict partagé

Les options de rigueur sont définies une seule fois dans [tsconfig.strict.json](tsconfig.strict.json) et héritées par l'API, l'appli et le paquet partagé.

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,    // tableau[i] est de type T | undefined
    "exactOptionalPropertyTypes": true,  // { a?: string } n'accepte pas { a: undefined }
    "noPropertyAccessFromIndexSignature": true,
    "useUnknownInCatchVariables": true   // catch (e) → e est unknown, pas any
  }
}
```

Exemple : avec `noUncheckedIndexedAccess`, il est impossible d'oublier qu'une liste peut être vide.

```ts
const [source] = await db.insert(sources).values(...).returning();
source.id;                       // ✗ erreur : 'source' is possibly 'undefined'
if (source === undefined) throw new Error('Source non créée');
source.id;                       // ✓ SourceId
```

### 2. Pas de `any` (ESLint)

[eslint.config.mjs](eslint.config.mjs) active `typescript-eslint` en mode `strictTypeChecked`, qui utilise l'information de type :

```js
'@typescript-eslint/no-explicit-any': 'error',        // interdit d'écrire any
'@typescript-eslint/no-unsafe-assignment': 'error',   // interdit d'utiliser un any reçu d'une lib
'@typescript-eslint/switch-exhaustiveness-check': 'error',
```

```ts
export const x: any = JSON.parse('1');
// ✗ Unexpected any. Specify a different type        @typescript-eslint/no-explicit-any
// ✗ Unsafe assignment of an `any` value             @typescript-eslint/no-unsafe-assignment
```

Une donnée de forme inconnue est typée `unknown`, puis validée par zod.

### 3. Types « branded » pour les identifiants

À l'exécution, un `SourceId` et un `ArticleId` sont tous les deux des chaînes UUID. Pour le compilateur, ce sont deux types incompatibles ([packages/shared/src/brand.ts](packages/shared/src/brand.ts)) :

```ts
export const SourceIdSchema = z.uuid().brand<'SourceId'>();
export type SourceId = z.infer<typeof SourceIdSchema>;   // string & z.$brand<'SourceId'>

export const ArticleIdSchema = z.uuid().brand<'ArticleId'>();
export type ArticleId = z.infer<typeof ArticleIdSchema>;
```

```ts
declare const articleId: ArticleId;
articlesRepository.insertNew(articleId, items);   // ✗ ArticleId n'est pas assignable à SourceId
articlesRepository.insertNew('abc', items);       // ✗ une string brute non plus
```

La marque est aussi posée sur les colonnes Drizzle ([apps/api/src/db/schema.ts](apps/api/src/db/schema.ts)) : une ligne lue en base porte donc déjà le bon type.

```ts
id: uuid('id').primaryKey().defaultRandom().$type<SourceId>(),
```

Un identifiant branded ne peut donc venir que de la base, ou d'une entrée validée par le schéma (comme le corps de `POST /ingest`).

### 4. Schémas zod partagés, types déduits avec `z.infer`

Les schémas sont dans `packages/shared` ; l'API et l'appli importent les **mêmes** schémas et types.

```ts
// packages/shared/src/schemas/article.ts
export const ArticleSchema = z.object({
  id: ArticleIdSchema,
  sourceId: SourceIdSchema,
  title: z.string().min(1),
  lead: z.string().nullable(),
  url: z.url({ protocol: /^https?$/ }),
  guid: z.string().min(1),
  publishedAt: IsoDateSchema,
  fetchedAt: IsoDateSchema,
});
export type Article = z.output<typeof ArticleSchema>;   // jamais réécrit à la main
```

Les autres types sont **dérivés** et non redéclarés. Si un champ change dans `ArticleSchema`, tous les types qui en dépendent changent avec lui :

```ts
// Réponse de GET /articles/today
export const TodayArticleSchema = ArticleSchema
  .omit({ sourceId: true, guid: true, fetchedAt: true })
  .extend({ source: SourceSummarySchema });          // SourceSchema.pick({ id, name })

// Côté API : ce que lit le service de flux
export type ParsedArticle = Pick<Article, 'title' | 'lead' | 'url' | 'guid' | 'publishedAt'>;
```

La requête Drizzle est typée par ce même type partagé. Si la sélection ne correspond pas à `TodayArticle`, la compilation échoue :

```ts
findPublishedSince(since: Date): Promise<TodayArticle[]> {
  return this.db.select({ id: articles.id, title: articles.title, /* … */
                          source: { id: sources.id, name: sources.name } })
    .from(articles).innerJoin(sources, eq(articles.sourceId, sources.id)) /* … */;
}
```

**Le cas des dates (codec zod).** En JSON, une date est une chaîne ; dans le code, c'est un objet `Date`. Un seul schéma décrit les deux formes ([packages/shared/src/date.ts](packages/shared/src/date.ts)) :

```ts
export const IsoDateSchema = z.codec(z.iso.datetime({ offset: true }), z.date(), {
  decode: (iso) => new Date(iso),
  encode: (date) => date.toISOString(),
});

type ArticleJson = z.input<typeof ArticleSchema>;   // publishedAt: string  (sur le réseau)
type Article     = z.output<typeof ArticleSchema>;  // publishedAt: Date    (dans le code)
```

L'API **encode** sa réponse (Date → string) et l'appli la **décode** (string → Date) avec le même schéma :

```ts
// API — apps/api/src/common/encode-response.ts
export function encodeResponse<S extends z.ZodType>(schema: S, data: z.output<S>): z.input<S> {
  return z.encode(schema, data);
}

// Appli — apps/mobile/src/api/client.ts
const parsed = TodayArticlesResponseSchema.safeParse(json);   // json: unknown
// parsed.data.articles[0].publishedAt est une vraie Date
```

### 5. `Result<T, E>` : une union discriminée à la place des exceptions

[packages/shared/src/result.ts](packages/shared/src/result.ts) :

```ts
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };
```

La lecture d'un flux ne lève jamais d'exception : toutes les erreurs possibles apparaissent dans sa signature.

```ts
// packages/shared/src/schemas/feed.ts
export const FeedErrorCodeSchema = z.enum(['FEED_UNREACHABLE', 'INVALID_XML', 'MISSING_DATE']);
export type FeedErrorCode = z.infer<typeof FeedErrorCodeSchema>;

// apps/api/src/feeds/feed-reader.service.ts
async readFeed(feedUrl: string): Promise<Result<FeedReadOutcome, FeedError>>
```

L'appelant ne peut lire la valeur qu'après avoir testé `ok` :

```ts
const result = await this.feedReader.readFeed(source.feedUrl);
result.value;                 // ✗ 'value' n'existe pas sur { ok: false; error: FeedError }
if (!result.ok) {
  return { status: 'failure', error: result.error };   // ici result.error est connu
}
const { articles, rejected } = result.value;           // ici result.value est connu
```

Les trois codes d'erreur n'ont pas la même portée :
- `FEED_UNREACHABLE` et `INVALID_XML` font échouer **tout le flux**. Ce sont les seuls autorisés dans `FeedError` (`FeedErrorCodeSchema.extract([...])`).
- `MISSING_DATE` ne concerne **qu'une entrée** : elle est écartée et comptée dans `rejected`, et les autres articles du flux sont gardés.

### 6. Tout ce qui vient de l'extérieur est validé par zod

| Source extérieure          | Validation                                                                     |
| -------------------------- | ------------------------------------------------------------------------------ |
| Variables d'environnement  | `EnvSchema` au démarrage de l'API ([env.ts](apps/api/src/config/env.ts))       |
| Entrées des flux RSS       | `FeedItemSchema` sur chaque entrée ([feed-item.schema.ts](apps/api/src/feeds/feed-item.schema.ts)) |
| Corps de requête           | `ZodValidationPipe(IngestRequestSchema)` → HTTP 400 si invalide                |
| Réponses de l'API (appli)  | `TodayArticlesResponseSchema.safeParse(json)` dans l'appli                     |
| Config de l'appli          | `EXPO_PUBLIC_API_URL` validée ([config.ts](apps/mobile/src/config.ts))         |

```ts
// Environnement : l'API refuse de démarrer si la configuration est fausse
export const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),   // "3000" → 3000
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  INGEST_CRON: z.string().default('*/30 * * * *')
    .refine((e) => validateCronExpression(e).valid, 'Expression cron invalide'),
});
export type Env = z.infer<typeof EnvSchema>;
```

```
Variables d'environnement invalides :
✖ Invalid input: expected number, received NaN
  → at PORT
✖ Invalid URL
  → at DATABASE_URL
```

Les typings de `rss-parser` affirment que `item.title` est une `string`, mais rien ne le garantit à l'exécution. Chaque entrée est donc traitée comme `unknown` :

```ts
for (const raw of items) {                          // raw: unknown
  const parsed = FeedItemSchema.safeParse(raw);
  if (!parsed.success) return err({ reason: 'INVALID_ENTRY', title: titleOf(raw) });
  if (parsed.data.isoDate === undefined) return err({ reason: 'MISSING_DATE', title: parsed.data.title });
  // …
}
```

```bash
$ curl -X POST localhost:3000/ingest -H 'content-type: application/json' -d '{"sourceIds":["pas-un-uuid"]}'
{"message":"Requête invalide","issues":{"formErrors":[],"fieldErrors":{"sourceIds":["Invalid UUID"]}}}
```

> **Limite à connaître.** Dans NestJS, rien ne relie le type écrit sur le paramètre (`body: IngestRequest`) à ce que renvoie le pipe : c'est une convention, pas une garantie. On l'écrit donc toujours avec `z.output<typeof LeSchéma>`, le schéma même qui est passé au pipe.

### 7. Unions discriminées pour les états

**État du résumé d'un sujet** ([summary.ts](packages/shared/src/schemas/summary.ts)). Chaque état ne porte que les champs qui le concernent : `text` n'existe pas tant que le résumé n'est pas prêt.

```ts
export const SummaryStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }),
  z.object({ status: z.literal('ready'), text: z.string().min(1), generatedAt: IsoDateSchema }),
  z.object({ status: z.literal('failed'), reason: z.string().min(1), attempts: z.number().int().positive() }),
]);
export type SummaryState = z.output<typeof SummaryStateSchema>;
// { status: 'pending' } | { status: 'ready'; text: string; generatedAt: Date }
// | { status: 'failed'; reason: string; attempts: number }
```

**En base, l'union est stockée à plat**, avec des colonnes nullables protégées par des contraintes CHECK. Deux fonctions exhaustives font la conversion ([summary-state.ts](apps/api/src/summaries/summary-state.ts)), et la cohérence est garantie des deux côtés :

```ts
export function summaryStateFromColumns(row: SummaryColumns): SummaryState {
  switch (row.summaryStatus) {
    case 'pending': return { status: 'pending' };
    case 'ready':
      if (row.summaryText === null || row.summaryGeneratedAt === null) throw new Error('…');
      return { status: 'ready', text: row.summaryText, generatedAt: row.summaryGeneratedAt };
    case 'failed': /* … */
  }
}
```

Les transitions sont une **fonction pure**, testée sans base ni réseau :

```ts
export function nextSummaryState(current: SummaryState, outcome: Result<string, string>, now: Date): SummaryState {
  if (outcome.ok) return { status: 'ready', text: outcome.value, generatedAt: now };
  switch (current.status) {
    case 'ready':   return current;                                            // on garde l'ancien résumé
    case 'pending': return { status: 'failed', reason: outcome.error, attempts: 1 };
    case 'failed':  return { status: 'failed', reason: outcome.error, attempts: current.attempts + 1 };
  }
}
```

**Les valeurs de l'enum PostgreSQL viennent du paquet partagé.** Un tuple `as const` sert à la fois à zod et à Drizzle (`pgEnum` exige un tuple non vide, un simple `string[]` est refusé) :

```ts
export const SUMMARY_STATUSES = ['pending', 'ready', 'failed'] as const;   // shared
export const SummaryStatusSchema = z.enum(SUMMARY_STATUSES);
export const summaryStatus = pgEnum('summary_status', SUMMARY_STATUSES);   // api/db/schema.ts
```

**Un client Mistral impossible à appeler sans clé.** Le constructeur exige une `string`. Sans `MISTRAL_API_KEY`, le module injecte `null`, et le type `EventSummarizer | null` oblige le service à traiter ce cas. Le service dépend d'une **interface** et pas de la classe : une classe qui a des membres `private` est nominale en TypeScript, et un faux client écrit dans un test ne lui serait pas assignable.

```ts
export interface EventSummarizer {
  summarizeEvent(articles: readonly SummaryInput[]): Promise<Result<GeneratedSummary, MistralError>>;
}
useFactory: (env: Env): EventSummarizer | null =>
  env.MISTRAL_API_KEY === undefined ? null : new MistralClient(env.MISTRAL_API_KEY, env.MISTRAL_MODEL),
```

La réponse de Mistral est une donnée extérieure comme une autre. Le JSON reçu est validé, puis le contenu généré par le modèle est validé à son tour par `GeneratedSummarySchema` ([mistral.client.ts](apps/api/src/summaries/mistral.client.ts)).

**État de l'écran « Sujets du jour »** ([today-state.ts](apps/mobile/src/features/today/today-state.ts)) :

```ts
export type TodayScreenState =
  | { readonly status: 'loading' }
  | { readonly status: 'empty' }
  | { readonly status: 'error'; readonly error: ApiError }
  | { readonly status: 'success'; readonly events: readonly TodayEvent[]; readonly summariesEnabled: boolean };
```

L'appli utilise un `GET` générique : le type du résultat est déduit du schéma passé en paramètre.

```ts
export async function getJson<S extends z.ZodType>(path: `/${string}`, schema: S): Promise<Result<z.output<S>, ApiError>>
getJson('/events/today', TodayEventsResponseSchema);   // → Result<TodayEventsResponse, ApiError>
```

Avec une union, les états impossibles ne peuvent pas être représentés (par exemple `loading: true` et `error` présents en même temps, comme avec trois booléens). Le rendu est un `switch` exhaustif : si on ajoute un état, TypeScript et ESLint signalent tous les endroits à compléter.

```tsx
// extrait simplifié de TodayScreen.tsx
switch (state.status) {
  case 'loading': return <ActivityIndicator />;
  case 'empty':   return <Text>Pas encore de sujets aujourd'hui.</Text>;
  case 'error':   return <ErrorView message={errorMessage(state.error)} onRetry={onRetry} />;
  case 'success': return <FlatList data={state.events} /* … */ />;   // events accessible ici seulement
}
```

Le rapport de `POST /ingest` suit le même principe : `{ status: 'success'; found; inserted; rejected } | { status: 'failure'; error }`.

### 8. `satisfies` pour les données écrites à la main

Le seed vérifie que chaque média a la forme d'une ligne insérable, sans perdre les types littéraux du tableau :

```ts
const SEED_SOURCES = [
  { name: 'Le Monde', feedUrl: 'https://www.lemonde.fr/rss/une.xml' },
  // …
] as const satisfies readonly NewSourceRow[];     // NewSourceRow = typeof sources.$inferInsert
```

Les libellés des rubriques utilisent le même mécanisme : oublier le libellé d'une nouvelle rubrique est une erreur de compilation ([category.ts](packages/shared/src/schemas/category.ts)).

```ts
export const CATEGORIES = ['politique', 'international', /* … */ 'opinion', 'autre'] as const;
export const CATEGORY_LABELS = {
  politique: 'Politique',
  // …
} as const satisfies Record<Category, string>;   // ✗ « Property 'sante' is missing » si on en oublie un
```

### 9. Le compilateur indique ce qu'il reste à modifier

Ajouter `category: CategorySchema` à `ArticleSchema` (paquet partagé) a fait apparaître, au typecheck suivant, **tous** les endroits à compléter, dans les deux applications :

```
src/articles/articles.repository.ts  Type '…' is not assignable to type 'Promise<TodayArticle[]>'   ← la requête ne sélectionne pas category
src/events/events.repository.ts      Argument of type '…' is not assignable to 'readonly TodayEventRow[]'
test/events-pipeline.spec.ts         Property 'category' is missing in type '…' but required in type 'ParsedArticle'
apps/mobile/…/today-state.test.ts    Property 'category' is missing in type '…'
```

C'est l'intérêt d'avoir un seul schéma, d'où tout le reste est déduit.

### 10. Deux pilotes de base, un seul type pour les dépôts

`DbClient` est une union discriminée sur `driver` ([client.ts](apps/api/src/db/client.ts)). Les dépôts n'utilisent que `db`, le type commun aux deux pilotes. `native` garde le type exact de chaque pilote, nécessaire à son migrateur.

```ts
export type DbClient =
  | { readonly driver: 'node-postgres';  readonly db: Database; readonly native: NodePgDatabase<typeof schema>; … }
  | { readonly driver: 'neon-websocket'; readonly db: Database; readonly native: NeonDatabase<typeof schema>; … };

switch (client.driver) {
  case 'node-postgres':  await migrateNodePg(client.native, { migrationsFolder }); return;   // native : NodePgDatabase
  case 'neon-websocket': await migrateNeon(client.native, { migrationsFolder }); return;     // native : NeonDatabase
}
```

Les filtres de l'appli suivent le même principe ([filters.ts](apps/mobile/src/features/today/filters.ts)) : `{ kind: 'headlines' } | { kind: 'category'; category }` et `{ kind: 'all' } | { kind: 'source'; sourceId: SourceId }`. Un filtre par média ne peut porter qu'un vrai `SourceId`.

---

## Tests

```bash
pnpm db:up && pnpm test
```

- **Lecture des flux** ([feed-reader.service.spec.ts](apps/api/test/feed-reader.service.spec.ts)), sur les 3 flux d'exemple de [apps/api/test/fixtures](apps/api/test/fixtures) :
  - flux valide : HTML du chapô nettoyé, `guid` remplacé par le lien quand il manque ;
  - article sans date : entrée écartée avec `MISSING_DATE`, les autres sont gardées ;
  - XML invalide : `INVALID_XML`, sans exception ;
  - en plus : flux injoignable (`FEED_UNREACHABLE`).
- **Règle des doublons** ([duplicates.spec.ts](apps/api/test/duplicates.spec.ts)), sur un vrai PostgreSQL (base `lazynews_test`) : une deuxième lecture du même flux n'insère rien, un doublon dans un même lot est ignoré, et un même `guid` reste accepté pour deux médias différents.
- **Articles du jour** ([articles-today.spec.ts](apps/api/test/articles-today.spec.ts)) : fenêtre de 24 h, tri, encodage et décodage des dates.
- **Regroupement** ([clustering.spec.ts](apps/api/test/clustering.spec.ts)) : même sujet regroupé, sujets différents séparés, rattachement à un sujet existant, écart de temps maximal.
- **Résumés** :
  - transitions d'état et conversion union ↔ colonnes ([summary-state.spec.ts](apps/api/test/summary-state.spec.ts)) ;
  - analyse de la réponse Mistral : chaîne, morceaux de texte, JSON invalide ([mistral-response.spec.ts](apps/api/test/mistral-response.spec.ts)).
- **Rubriques** ([categorize.spec.ts](apps/api/test/categorize.spec.ts)) : balises du flux, URL, mots-clés du titre, et vote majoritaire qui écarte les chroniques.
- **Pipeline en base** ([events-pipeline.spec.ts](apps/api/test/events-pipeline.spec.ts)) : regroupement, tri des sujets, rattachement tardif, puis résumés avec un faux client Mistral (succès et consommation, échec, 429, budget atteint, absence de clé).
- **Appli** :
  - état de l'écran et rechargement qui garde la liste ([today-state.test.ts](apps/mobile/src/features/today/today-state.test.ts)) ;
  - filtres par rubrique et par média, et séparation « À la une » / « En bref » ([filters.test.ts](apps/mobile/src/features/today/filters.test.ts)).

## Médias de départ

Le Monde, Libération, 20 Minutes, RFI, franceinfo, France Inter (chroniques et émissions). Flux vérifiés le 16/12/2026.
