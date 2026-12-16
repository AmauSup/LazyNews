import { TodayArticlesResponseSchema } from '@lazynews/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArticlesRepository } from '../src/articles/articles.repository.js';
import { encodeResponse } from '../src/common/encode-response.js';
import type { DbClient } from '../src/db/client.js';
import { sources } from '../src/db/schema.js';
import type { ParsedArticle } from '../src/feeds/feed-reader.service.js';
import { resetTestDb, setupTestDb } from './helpers/test-db.js';

const NOW = new Date('2026-12-16T12:00:00.000Z');
const hoursAgo = (hours: number): Date => new Date(NOW.getTime() - hours * 3_600_000);

function article(title: string, publishedAt: Date): ParsedArticle {
  return { title, lead: null, url: `https://exemple.fr/${title}`, category: 'autre', guid: title, publishedAt };
}

describe('Articles des dernières 24 h', () => {
  let client: DbClient;
  let repository: ArticlesRepository;

  beforeAll(async () => {
    client = await setupTestDb();
    repository = new ArticlesRepository(client.db);
  });
  beforeEach(() => resetTestDb(client));
  afterAll(() => client.close());

  it('renvoie seulement les articles récents, du plus récent au plus ancien', async () => {
    const [source] = await client.db
      .insert(sources)
      .values({ name: 'Journal', feedUrl: 'https://journal.exemple.fr/rss' })
      .returning();
    if (source === undefined) throw new Error('Source non créée');

    await repository.insertNew(source.id, [
      article('il-y-a-5h', hoursAgo(5)),
      article('il-y-a-30h', hoursAgo(30)),
      article('il-y-a-1h', hoursAgo(1)),
    ]);

    const found = await repository.findPublishedSince(hoursAgo(24));

    expect(found.map((a) => a.title)).toEqual(['il-y-a-1h', 'il-y-a-5h']);
    expect(found[0]?.source).toEqual({ id: source.id, name: 'Journal' });

    // La réponse encodée respecte le schéma partagé : dates en chaînes ISO
    const json = encodeResponse(TodayArticlesResponseSchema, { since: hoursAgo(24), articles: found });
    expect(json.articles[0]?.publishedAt).toBe('2026-12-16T11:00:00.000Z');
    // …et l'appli retrouve des objets Date en la décodant
    const decoded = TodayArticlesResponseSchema.decode(json);
    expect(decoded.articles[0]?.publishedAt).toEqual(hoursAgo(1));
  });
});
