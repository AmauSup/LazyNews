# LazyNews

LazyNews rassemble l'actualité de médias fiables à partir de leurs flux RSS, dans une appli Android et web.
Prochaines étapes : regrouper les articles par événement et les résumer avec Mistral.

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
pnpm ingest       # = curl -X POST http://localhost:3000/ingest
```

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
| `POST /ingest`         | Lit les flux maintenant. Corps optionnel : `{ "sourceIds": ["<uuid>", …] }`   |
| `GET /articles/today`  | Articles des dernières 24 h, du plus récent au plus ancien                    |

### Passer sur Neon

Seule la variable `DATABASE_URL` change (URL fournie par Neon, avec `?sslmode=require`), puis `pnpm db:migrate`.

## Base de données

```
sources                                  articles
───────────────────────────              ─────────────────────────────────────────
id          uuid  PK          ◄───┐      id            uuid  PK
name        text                  └───── source_id     uuid  FK → sources (cascade)
feed_url    text  UNIQUE                 title         text
is_active   boolean                      lead          text  NULL (chapô en texte brut)
created_at  timestamptz                  url           text
                                         guid          text
                                         published_at  timestamptz  (index DESC)
                                         fetched_at    timestamptz
                                         UNIQUE (source_id, guid)  ← règle des doublons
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

**État futur d'un résumé (préparé, pas encore utilisé)** ([summary.ts](packages/shared/src/schemas/summary.ts)). Chaque état ne porte que les champs qui le concernent : `text` n'existe pas tant que le résumé n'est pas prêt.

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

**État de l'écran « Articles du jour »** ([today-state.ts](apps/mobile/src/features/today/today-state.ts)) :

```ts
export type TodayScreenState =
  | { readonly status: 'loading' }
  | { readonly status: 'empty' }
  | { readonly status: 'error'; readonly error: ApiError }
  | { readonly status: 'success'; readonly articles: readonly TodayArticle[] };
```

Avec une union, les états impossibles ne peuvent pas être représentés (par exemple `loading: true` et `error` présents en même temps, comme avec trois booléens). Le rendu est un `switch` exhaustif : si on ajoute un état, TypeScript et ESLint signalent tous les endroits à compléter.

```tsx
// extrait simplifié de TodayScreen.tsx
switch (state.status) {
  case 'loading': return <ActivityIndicator />;
  case 'empty':   return <Text>Pas encore de sujets aujourd'hui.</Text>;
  case 'error':   return <ErrorView message={errorMessage(state.error)} onRetry={onRetry} />;
  case 'success': return <FlatList data={state.articles} /* … */ />;   // articles accessible ici seulement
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
- **État de l'écran** ([today-state.test.ts](apps/mobile/src/features/today/today-state.test.ts)) : passage de la réponse de l'API à l'état de l'écran.

## Médias de départ

Le Monde, Libération, 20 Minutes, RFI, France Inter. Flux vérifiés le 16/12/2026.
