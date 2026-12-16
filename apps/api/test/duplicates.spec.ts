import { count } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArticlesRepository } from '../src/articles/articles.repository.js';
import type { DbClient } from '../src/db/client.js';
import { articles, sources } from '../src/db/schema.js';
import { FeedReaderService, type ParsedArticle } from '../src/feeds/feed-reader.service.js';
import { readFixture } from './helpers/fixtures.js';
import { resetTestDb, setupTestDb } from './helpers/test-db.js';

/** Test d'intégration sur un vrai PostgreSQL (base lazynews_test du docker compose). */
describe('Règle des doublons (source_id, guid)', () => {
  let client: DbClient;
  let repository: ArticlesRepository;

  beforeAll(async () => {
    client = await setupTestDb();
    repository = new ArticlesRepository(client.db);
  });
  beforeEach(() => resetTestDb(client));
  afterAll(() => client.close());

  async function createSource(name: string) {
    const [source] = await client.db
      .insert(sources)
      .values({ name, feedUrl: `https://${name}.exemple.fr/rss` })
      .returning();
    if (source === undefined) throw new Error('Source non créée');
    return source;
  }

  async function parsedArticles(): Promise<readonly ParsedArticle[]> {
    const result = await new FeedReaderService().parseXml(await readFixture('valid-feed'));
    if (!result.ok) throw new Error(result.error.code);
    return result.value.articles;
  }

  async function countArticles(): Promise<number> {
    const [row] = await client.db.select({ value: count() }).from(articles);
    return row?.value ?? 0;
  }

  it("n'enregistre pas deux fois le même article d'un même média", async () => {
    const source = await createSource('journal');
    const items = await parsedArticles();

    expect(await repository.insertNew(source.id, items)).toBe(3);
    // Deuxième lecture du même flux : tout est ignoré, sans erreur
    expect(await repository.insertNew(source.id, items)).toBe(0);
    expect(await countArticles()).toBe(3);
  });

  it('ignore un doublon présent dans un même lot', async () => {
    const source = await createSource('journal');
    const [first] = await parsedArticles();
    if (first === undefined) throw new Error('Fixture vide');

    expect(await repository.insertNew(source.id, [first, { ...first, title: 'Titre modifié' }])).toBe(1);
  });

  it('accepte le même guid pour deux médias différents', async () => {
    const a = await createSource('journal-a');
    const b = await createSource('journal-b');
    const items = await parsedArticles();

    expect(await repository.insertNew(a.id, items)).toBe(3);
    expect(await repository.insertNew(b.id, items)).toBe(3);
    expect(await countArticles()).toBe(6);
  });
});
