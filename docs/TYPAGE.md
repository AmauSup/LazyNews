# Typage dans LazyNews : définitions et preuves

Ce document définit chaque notion de typage utilisée dans le projet et cite **l'endroit exact du code** où elle est appliquée.

Les liens pointent vers le commit [`edab591`](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778) : les numéros de ligne restent justes même si le code évolue ensuite.

## Comment vérifier soi-même

```bash
pnpm install && pnpm db:up
pnpm typecheck   # TypeScript strict sur tout le monorepo, y compris le fichier de preuves
pnpm lint        # ESLint strictTypeChecked : any interdit
pnpm test        # 58 tests (46 côté API, 12 côté appli)
```

### Constats vérifiables, dans le code de production (`packages/shared/src`, `apps/api/src`, `apps/mobile/src`)

| Constat | Résultat | Commande de vérification |
| --- | --- | --- |
| Occurrences de `any` | **0** | `grep -rnw "any" packages/shared/src apps/api/src apps/mobile/src` |
| `eslint-disable`, `@ts-ignore`, `@ts-nocheck` | **0** | `grep -rnE "eslint-disable\|@ts-ignore\|@ts-nocheck" packages apps/*/src` |
| Assertions de type `as X` (hors `as const`) | **0** | `grep -rnE " as [A-Z]" packages/shared/src apps/api/src apps/mobile/src --include=*.ts --include=*.tsx \| grep -v test` |
| Assertions non-null `x!` | **0** | interdites par `strictTypeChecked` (`no-non-null-assertion`) |
| Lignes contenant `readonly` | 157 | `grep -rnw readonly packages/shared/src apps/*/src \| wc -l` |

### Preuves exécutées par le compilateur

Deux fichiers, [apps/api/type-proofs/type-proofs.ts](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts) (15 preuves) et [apps/mobile/type-proofs/type-proofs.ts](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/type-proofs/type-proofs.ts) (4 preuves), contiennent **19 lignes de code volontairement faux**, chacune précédée de `// @ts-expect-error`. Si TypeScript acceptait l'une d'elles, `pnpm typecheck` échouerait avec « Unused '@ts-expect-error' directive ».

Ces preuves ne sont donc pas de simples affirmations : elles sont rejouées à chaque compilation. Le fichier contient aussi des vérifications positives `expectTypeOf(...)` sur les types déduits. Dans la suite du document, chaque notion renvoie à sa preuve, avec le message d'erreur réel du compilateur.

Contrôle inverse effectué : sur une copie des fichiers sans les directives, `tsc` signale exactement **15 + 4 erreurs**, une par ligne fausse.

---

## 1. Mode strict et options de rigueur

**Définition.**
- `strict` active les vérifications strictes de TypeScript : `null` et `undefined` sont des types à part entière, l'inférence implicite de `any` est interdite, etc.
- Les options supplémentaires durcissent encore les règles :
  - `noUncheckedIndexedAccess` : `t[i]` est de type `T | undefined` ;
  - `exactOptionalPropertyTypes` : une propriété optionnelle n'accepte pas `undefined` explicite ;
  - `useUnknownInCatchVariables` : `catch (e)` donne `e: unknown` ;
  - `noPropertyAccessFromIndexSignature` : une clé dynamique se lit avec `obj['clé']`, pas `obj.clé`.

**Dans le projet.**
- Options définies une seule fois : [tsconfig.strict.json:5-12](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/tsconfig.strict.json#L5-L12).
- Héritées par tout le monorepo :
  - code Node : [tsconfig.base.json:4](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/tsconfig.base.json#L4), lui-même hérité par [l'API](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/tsconfig.json#L2) et par le [paquet partagé](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/tsconfig.json#L2) ;
  - appli Expo : [apps/mobile/tsconfig.json:2](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/tsconfig.json#L2).

**Preuves.**

| Option | Preuve | Erreur du compilateur |
| --- | --- | --- |
| `noUncheckedIndexedAccess` | [type-proofs.ts:98-99](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L98-L99) | `TS2532 Object is possibly 'undefined'.` |
| `exactOptionalPropertyTypes` | [type-proofs.ts:104-105](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L104-L105) | `TS2375 Type '{ headline: undefined; }' is not assignable…` |

Exemple réel de garde rendue obligatoire : [events.repository.ts:78](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/events/events.repository.ts#L78) (`if (created === undefined) throw …`).

## 2. Interdiction de `any` (ESLint)

**Définition.** `any` désactive toute vérification sur une valeur. Les règles `no-explicit-any` et `no-unsafe-*` de typescript-eslint interdisent de l'écrire, et aussi d'utiliser un `any` venu d'une bibliothèque : l'assigner, l'appeler, lire ses propriétés ou le renvoyer.

**Dans le projet.**
- Préréglage strict avec information de type : [eslint.config.mjs:24](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/eslint.config.mjs#L24).
- Règles activées en erreur : [eslint.config.mjs:36-41](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/eslint.config.mjs#L36-L41).

**Preuve.** 0 occurrence dans le code (voir le tableau ci-dessus). Un fichier qui contient `const x: any = JSON.parse('1')` est refusé par le lint :

```
1:14  error  Unsafe assignment of an `any` value       @typescript-eslint/no-unsafe-assignment
1:17  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
```

## 3. `unknown` pour les données de forme inconnue

**Définition.** `unknown` est le type sûr de « valeur dont on ne sait rien ». Contrairement à `any`, on ne peut rien en faire tant qu'on ne l'a pas **rétrécie** (vérification ou validation zod).

**Dans le projet.**
- Une entrée de flux RSS est reçue en `unknown`, puis validée : [feed-reader.service.ts:80-81](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L80-L81).
- La réponse de Mistral : [mistral.client.ts:74-75](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L74-L75).
- Le JSON reçu par l'appli : [client.ts:29-35](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L29-L35).
- Le corps de requête : [zod-validation.pipe.ts:12-13](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/common/zod-validation.pipe.ts#L12-L13).
- Les erreurs attrapées (`catch (error: unknown)`) : [feed-reader.service.ts:73](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L73), [ingest.scheduler.ts:35](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/ingest/ingest.scheduler.ts#L35).

**Preuve.** [type-proofs.ts:110-111](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L110-L111) → `TS18046 'json' is of type 'unknown'.`

## 4. Types déduits des schémas (`z.infer`, `z.input`, `z.output`)

**Définition.** Le type n'est jamais écrit à la main : il est **calculé** à partir du schéma zod qui sert aussi à valider à l'exécution. Une seule source de vérité :
- `z.infer` / `z.output` donnent le type après validation ;
- `z.input` donne le type avant transformation (par exemple le JSON reçu).

**Dans le projet** (paquet partagé, utilisé par l'API **et** l'appli) :
- `Article` / `ArticleJson` : [article.ts:21-22](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/article.ts#L21-L22) ;
- `Source` / `SourceJson` : [source.ts:14-16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/source.ts#L14-L16) ;
- `TodayEvent` : [event.ts:29](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/event.ts#L29) ;
- `SummaryState` : [summary.ts:28](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/summary.ts#L28) ;
- réponses de routes : [api.ts:19](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/api.ts#L19), [api.ts:54-55](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/api.ts#L54-L55), [api.ts:85-86](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/api.ts#L85-L86), [event.ts:38-39](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/event.ts#L38-L39) ;
- variables d'environnement : [env.ts:33](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/config/env.ts#L33).

**Preuves.**
- `Env['PORT']` vaut `number` (et non `string`) grâce à `z.coerce` : [type-proofs.ts:56](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L56).
- Un article sans `category` ne correspond plus au type déduit : [type-proofs.ts:61-62](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L61-L62) → `TS2741 Property 'category' is missing…`

## 5. Codec : deux types pour une même donnée

**Définition.** Un codec zod décrit une donnée qui n'a pas la même forme selon le côté : une chaîne ISO dans le JSON, un objet `Date` dans le code. `z.input` et `z.output` diffèrent alors. `z.encode` et `z.decode` passent d'une forme à l'autre.

**Dans le projet.**
- Définition : [date.ts:10](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/date.ts#L10).
- Encodage côté API : [encode-response.ts:10-11](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/common/encode-response.ts#L10-L11).
- Décodage testé : [articles-today.spec.ts:50](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/test/articles-today.spec.ts#L50).

**Preuve.** [type-proofs.ts:52-54](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L52-L54) : `expectTypeOf<z.input<typeof IsoDateSchema>>().toEqualTypeOf<string>()` et `z.output` → `Date`.

## 6. Composition de schémas (types dérivés)

**Définition.** On construit un schéma à partir d'un autre (`omit`, `pick`, `extend`, `extract`) au lieu de redéclarer ses champs. Le type dérivé suit automatiquement les changements du schéma d'origine.

**Dans le projet.**
- `TodayArticleSchema = ArticleSchema.omit(…).extend(…)` : [api.ts:71-75](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/api.ts#L71-L75).
- `SourceSummarySchema = SourceSchema.pick(…)` : [source.ts:19](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/source.ts#L19).
- `FeedErrorCodeSchema.extract([...])`, sous-ensemble d'une énumération : [feed.ts:14](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/feed.ts#L14).

**Preuve (vécue).** L'ajout de `category` à `ArticleSchema` a provoqué au typecheck suivant des erreurs dans la requête Drizzle, le regroupement en sujets et les fixtures de test des deux applications. C'est documenté dans la section 9 du [README](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/README.md).

## 7. Types « branded » (nominaux)

**Définition.** TypeScript compare les types par leur **structure** : deux `string` sont interchangeables. Une « marque » (brand) ajoute un composant fictif au type (`string & $brand<'SourceId'>`) : à l'exécution c'est toujours une chaîne, mais pour le compilateur un `SourceId` n'est ni un `ArticleId`, ni une `string` quelconque.

**Dans le projet.**
- Définitions : [brand.ts:9-16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/brand.ts#L9-L16).
- Reliées aux colonnes de la base avec `$type<…>()` : [schema.ts:24](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/schema.ts#L24), [schema.ts:78-86](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/schema.ts#L78-L86).

**Preuves.**

| Ce qui est refusé | Preuve | Erreur du compilateur |
| --- | --- | --- |
| Filtrer par un média avec une simple chaîne | [appli type-proofs.ts:17-18](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/type-proofs/type-proofs.ts#L17-L18) | `TS2322 Type 'string' is not assignable to type 'string & $brand<"SourceId">'.` |
| Passer un `ArticleId` à la place d'un `SourceId` | [type-proofs.ts:38-39](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L38-L39) | `TS2345 Argument of type 'string & $brand<"ArticleId">' is not assignable…` |
| Passer une chaîne brute, même un UUID valide | [type-proofs.ts:40-41](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L40-L41) | `TS2345 Argument of type 'string' is not assignable…` |

Seul le schéma fabrique un `SourceId` : [type-proofs.ts:45-47](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L45-L47).

## 8. Unions discriminées

**Définition.** Une union de types objets qui partagent une propriété littérale (le **discriminant** : `status`, `kind`, `ok`, `driver`…). En testant ce discriminant, TypeScript sait quelle variante il manipule et quels champs existent. Les états incohérents ne sont pas représentables.

**Dans le projet.**

| Union | Discriminant | Emplacement |
| --- | --- | --- |
| `SummaryState` (pending / ready / failed) | `status` | [summary.ts:15](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/summary.ts#L15) |
| `SourceIngestReport` (success / failure) | `status` | [api.ts:22](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/api.ts#L22) |
| `Result<T, E>` | `ok` | [result.ts:7](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/result.ts#L7) |
| `MistralError` | `kind` | [mistral.client.ts:5](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L5) |
| `DbClient` (node-postgres / neon-websocket) | `driver` | [client.ts:23](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/client.ts#L23) |
| `GroupTarget` (regroupement) | `kind` | [plan-clustering.ts:52](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/events/clustering/plan-clustering.ts#L52) |
| `ApiError` (appli) | `kind` | [client.ts:6](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L6) |
| `TodayScreenState` (loading / empty / error / success) | `status` | [today-state.ts:9](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.ts#L9) |
| `SummaryDisplay` | `kind` | [today-state.ts:48](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.ts#L48) |
| `CategoryFilter`, `SourceFilter` | `kind` | [filters.ts:9-10](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/filters.ts#L9-L10) — preuves : [type-proofs.ts (appli):17-20](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/type-proofs/type-proofs.ts#L17-L20) |
| `Section` (À la une / En bref) | `kind` | [TodayScreen.tsx:71](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/TodayScreen.tsx#L71) |
| `Route` (navigation) | `name` | [App.tsx:11](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/App.tsx#L11) |

**Preuves.** [type-proofs.ts:76-81](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L76-L81) :
- un résumé `ready` sans texte → `TS2322` ;
- un `pending` avec du texte → `TS2353 Object literal may only specify known properties` ;
- un `failed` sans nombre de tentatives → `TS2322` ;
- côté appli, un écran « loading » qui porterait une liste : [apps/mobile/type-proofs/type-proofs.ts:23-24](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/type-proofs/type-proofs.ts#L23-L24) → `TS2353`.

## 9. Rétrécissement de type (narrowing)

**Définition.** Après un test (`if`, `switch`, `typeof`, `instanceof`, `in`, comparaison à `null`/`undefined`), TypeScript réduit le type de la variable dans la branche concernée.

**Dans le projet.**

| Forme | Emplacement |
| --- | --- |
| Discriminant `ok` | [feed-reader.service.ts:39](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L39) (`if (!download.ok) return download;`), [ingest.service.ts:58](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/ingest/ingest.service.ts#L58), [today-state.ts:23](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.ts#L23) |
| `success` de zod | [env.ts:51](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/config/env.ts#L51), [feed-reader.service.ts:82](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L82) |
| `typeof`, `in` sur un `unknown` | [feed-reader.service.ts:102](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L102) |
| `instanceof Error` | [feed-reader.service.ts:109](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L109) |
| `typeof` sur une union `string \| chunks[]` | [mistral.client.ts:81](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L81) |
| Comparaison à `null` | [summary.service.ts:78](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary.service.ts#L78) |

**Preuve.** Sans test préalable, `result.value` n'existe pas : [type-proofs.ts:68-69](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L68-L69) → `TS2339 Property 'value' does not exist on type 'Result<…>'`.

## 10. Vérification d'exhaustivité

**Définition.** Un `switch` sur un discriminant doit traiter **tous** les cas. Avec `noImplicitReturns` et un type de retour déclaré, oublier un cas est une erreur de compilation. La règle ESLint `switch-exhaustiveness-check` le vérifie aussi.

**Dans le projet.**
- La règle ESLint : [eslint.config.mjs:43](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/eslint.config.mjs#L43).
- Côté API : [summary-state.ts:18](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary-state.ts#L18), [:34](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary-state.ts#L34), [:56](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary-state.ts#L56), [:78](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary-state.ts#L78), [mistral.client.ts:13](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L13), [client.ts:53](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/client.ts#L53).
- Côté appli : [today-state.ts:37](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.ts#L37), [filters.ts:23](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/filters.ts#L23), [TodayScreen.tsx:35](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/TodayScreen.tsx#L35).

**Preuve.** [type-proofs.ts:85-86](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L85-L86) → `TS2366 Function lacks ending return statement and return type does not include 'undefined'.`

## 11. `Result<T, E>` et le type `never`

**Définition.** `Result` représente un succès ou un échec **dans le type de retour**, à la place d'une exception invisible dans la signature. `never` est le type sans aucune valeur : `ok()` renvoie un `Result<T, never>`, assignable à n'importe quel `Result<T, E>`.

**Dans le projet.**
- Définition : [result.ts:7-12](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/result.ts#L7-L12).
- Utilisations :
  - lecture d'un flux : [feed-reader.service.ts:37](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L37) ;
  - appel à Mistral : [mistral.client.ts:140](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L140) ;
  - appel à l'API depuis l'appli : [client.ts:20](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L20).

**Preuve.** Voir la section 9 (lecture de `value` refusée).

## 12. Génériques

**Définition.** Une fonction ou un type paramétré par un autre type. Le résultat est typé selon ce qu'on lui passe.

**Dans le projet.**
- `encodeResponse<S extends z.ZodType>` : la donnée doit avoir le type de sortie du schéma passé en paramètre ([encode-response.ts:10](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/common/encode-response.ts#L10)).
- `getJson<S>(path, schema)` : le résultat est typé par le schéma ([client.ts:16-20](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L16-L20)).
- `ZodValidationPipe<S>` : [zod-validation.pipe.ts:9](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/common/zod-validation.pipe.ts#L9).
- `Result<T, E>` : [result.ts:7](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/result.ts#L7).
- `SectionList<TodayEvent, Section>` : [TodayScreen.tsx:95](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/TodayScreen.tsx#L95).

## 13. Types utilitaires

**Définition.** Types fournis par TypeScript qui en transforment un autre :
- `Pick` et `Omit` gardent ou retirent des champs ;
- `Partial` rend les champs optionnels ;
- `Record` construit un objet à clés connues ;
- `ReturnType` donne le type de retour d'une fonction ;
- `Readonly` interdit la modification.

**Dans le projet.**

| Type utilitaire | Emplacement |
| --- | --- |
| `Pick<Article, …>` | [feed-reader.service.ts:16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L16), [summary-state.ts:8](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary-state.ts#L8) |
| `Partial<Omit<EventRow, 'id'>>` | [events.repository.ts:136](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/events/events.repository.ts#L136) |
| `Readonly<Record<string, Category>>` | [categorize.ts:17](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/categorize.ts#L17) |
| `ReturnType<typeof categoryCounts>` | [FilterBar.tsx:9](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/FilterBar.tsx#L9) |
| Types d'accès indexé `DbClient['driver']` | [client.ts:27](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/client.ts#L27) |

## 14. Types littéraux, `as const`, `satisfies`

**Définition.**
- `as const` conserve les valeurs **littérales** (`'pending'` plutôt que `string`) et rend les tableaux en lecture seule (tuples).
- `satisfies` vérifie qu'une valeur respecte un type **sans élargir** son type déduit.

**Dans le projet.**
- Les tuples `CATEGORIES` et `SUMMARY_STATUSES` ([category.ts:4-16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/category.ts#L4-L16), [summary.ts:6](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/summary.ts#L6)) servent à la fois à zod et à l'enum PostgreSQL de Drizzle ([schema.ts:32-33](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/schema.ts#L32-L33)). Ce point était imposé par le typage : `pgEnum` exige un tuple non vide et refuse un `string[]`.
- Libellés complets garantis : [category.ts:36](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/packages/shared/src/schemas/category.ts#L36) (`as const satisfies Record<Category, string>`).
- Données de départ : [seed.ts:18](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/seed.ts#L18) (`as const satisfies readonly NewSourceRow[]`).
- Union de littéraux `StopReason` : [summary.service.ts:25](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary.service.ts#L25).

**Preuves.**
- Un libellé oublié : [type-proofs.ts:127](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L127) → `TS1360 Type '{ politique: string; … }' does not satisfy the expected type…`
- Le littéral conservé : [type-proofs.ts:130](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L130).

## 15. Type littéral de gabarit (template literal type)

**Définition.** Un type chaîne décrit par un motif, par exemple `` `/${string}` `` : toute chaîne qui commence par `/`.

**Dans le projet.** Le chemin passé à `getJson` doit commencer par `/` : [client.ts:17](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L17).

**Preuve.** [apps/mobile/type-proofs/type-proofs.ts:12-13](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/type-proofs/type-proofs.ts#L12-L13) → `TS2345 Argument of type '"events/today"' is not assignable to parameter of type '`/${string}`'.`

## 16. Immutabilité (`readonly`)

**Définition.** `readonly` interdit de réassigner une propriété. `readonly T[]` interdit de modifier un tableau (`push`, `splice`…).

**Dans le projet.** 157 lignes contiennent `readonly`, par exemple :
- le résultat d'une lecture de flux : [feed-reader.service.ts:26](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L26) ;
- chaque variante de l'état de l'écran : [today-state.ts:9](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.ts#L9).

**Preuve.** [type-proofs.ts:135-136](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L135-L136) → `TS2339 Property 'push' does not exist on type 'readonly ParsedArticle[]'.`

## 17. Valeurs nullables et injection typée

**Définition.** Un type `T | null` oblige à traiter le cas `null` avant toute utilisation (`strictNullChecks`, inclus dans `strict`). Dépendre d'une **interface** plutôt que d'une classe permet de substituer une implémentation, par exemple un faux client dans un test.

**Dans le projet.**
- Sans clé Mistral, le module injecte `null` : [summaries.module.ts:16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summaries.module.ts#L16).
- Le service reçoit `EventSummarizer | null` : [summary.service.ts:39](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/summary.service.ts#L39).
- Interface implémentée par le vrai client : [mistral.client.ts:124](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L124), [:134](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L134).

**Preuve.** [type-proofs.ts:142-143](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L142-L143) → `TS18047 'mistral' is possibly 'null'.`

## 18. Types déduits de la base de données

**Définition.** Drizzle calcule les types des lignes à partir de la déclaration des tables : `$inferSelect` pour une ligne lue, `$inferInsert` pour une ligne à insérer. `$type<…>()` raffine le type d'une colonne, par exemple avec une marque.

**Dans le projet.**
- Types des lignes : [schema.ts:120-124](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/schema.ts#L120-L124).
- Une requête typée directement par le type partagé : [articles.repository.ts:36](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/articles/articles.repository.ts#L36) (`Promise<TodayArticle[]>`). Si la sélection ne correspond pas, la compilation échoue.

**Preuve.** [type-proofs.ts:149-150](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/type-proofs/type-proofs.ts#L149-L150) : le type commun `db` est refusé par le migrateur node-postgres (`TS2379`). La variante `native`, rétrécie par le discriminant `driver`, est acceptée.

## 19. Fusion de déclarations (declaration merging)

**Définition.** On peut compléter une interface existante en la redéclarant : ses membres s'ajoutent à ceux d'origine.

**Dans le projet.** `process.env.EXPO_PUBLIC_API_URL` devient une propriété connue de `ProcessEnv`, de type `string | undefined`, au lieu d'une clé quelconque : [env.d.ts:3-6](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/env.d.ts#L3-L6). Cela permet l'accès par point exigé par Expo, sans désactiver `noPropertyAccessFromIndexSignature`.

## 20. Imports de types

**Définition.** `import type` importe uniquement des types : l'import est effacé à la compilation. La règle `consistent-type-imports` l'impose.

**Dans le projet.** La règle est active : [eslint.config.mjs:44](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/eslint.config.mjs#L44). Il y a 57 lignes d'import de types dans le code.

## 21. Validation de tout ce qui vient de l'extérieur

**Définition.** Les types TypeScript disparaissent à l'exécution : une donnée externe peut avoir n'importe quelle forme, quoi que dise son type. Chaque frontière est donc protégée par un schéma zod, dont le type est déduit (section 4).

| Donnée extérieure | Validation |
| --- | --- |
| Variables d'environnement de l'API | [env.ts:14-23](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/config/env.ts#L14-L23), [env.ts:50](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/config/env.ts#L50) |
| Variables de l'appli | [config.ts:9-16](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/config.ts#L9-L16) |
| Entrées des flux RSS | [feed-item.schema.ts:9](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-item.schema.ts#L9), [feed-reader.service.ts:81](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/feeds/feed-reader.service.ts#L81) |
| Corps de `POST /ingest` | [ingest.controller.ts:20](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/ingest/ingest.controller.ts#L20) |
| Réponse HTTP de Mistral | [mistral.client.ts:57](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L57) |
| Contenu généré par Mistral | [mistral.client.ts:33](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L33), [:91](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/summaries/mistral.client.ts#L91) |
| Réponses de l'API reçues par l'appli | [client.ts:35](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/api/client.ts#L35) |
| Cohérence de l'état du résumé en base | contraintes CHECK : [schema.ts:64-71](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/db/schema.ts#L64-L71) |

---

## Limites et exceptions assumées

1. **12 assertions `as SourceId` / `ArticleId` / `EventId`, uniquement dans les tests**, pour fabriquer des identifiants de test. Par exemple [today-state.test.ts:14](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/today-state.test.ts#L14) et [filters.test.ts:5](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/mobile/src/features/today/filters.test.ts#L5). Le code de production n'en contient aucune.
2. **Les dossiers `type-proofs/` sont exclus d'ESLint** ([eslint.config.mjs:18-19](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/eslint.config.mjs#L18-L19)), car il contient du code faux par construction. Il reste vérifié par `tsc`.
3. **NestJS ne relie pas le type d'un paramètre `@Body()` au type renvoyé par le pipe.** C'est une convention : le paramètre est typé avec `IngestRequest`, déduit du même schéma que celui passé au pipe ([ingest.controller.ts:20](https://github.com/AmauSup/LazyNews/blob/edab591564f9c6809361900aea0fc83d9a202778/apps/api/src/ingest/ingest.controller.ts#L20)).
4. **Typage structurel.** Lors de l'écriture des preuves, une affirmation s'est révélée fausse et a été retirée : TypeScript accepte de passer une base node-postgres au migrateur Neon, car leurs types sont structurellement compatibles. C'est la règle du typage structurel : deux types qui ont la même forme sont compatibles. C'est précisément pour contrer cette règle que les identifiants sont « branded » (section 7).
5. **Les typings de `rss-parser` ne sont pas utilisés comme garantie.** Ils promettent des `string` que rien ne garantit à l'exécution. Les entrées sont traitées comme `unknown` puis validées (section 3).
