// Aperçu du regroupement sur les articles en base, sans rien écrire.
// Usage : pnpm --filter @lazynews/api events:preview [seuil]   (ex. 0.25)
import { eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { loadDotEnv, parseEnv } from '../config/env.js';
import { createDbClient } from '../db/client.js';
import { articles, sources } from '../db/schema.js';
import { DEFAULT_CLUSTERING_OPTIONS, planClustering } from './clustering/plan-clustering.js';

const threshold = z.coerce
  .number()
  .min(0)
  .max(1)
  .default(DEFAULT_CLUSTERING_OPTIONS.threshold)
  .parse(process.argv[2]);

loadDotEnv();
const client = createDbClient(parseEnv(process.env).DATABASE_URL);
try {
  const rows = await client.db
    .select({
      id: articles.id,
      title: articles.title,
      lead: articles.lead,
      publishedAt: articles.publishedAt,
      sourceName: sources.name,
    })
    .from(articles)
    .innerJoin(sources, eq(sources.id, articles.sourceId))
    .where(gte(articles.publishedAt, new Date(Date.now() - 48 * 3_600_000)));

  const byId = new Map(rows.map((row) => [row.id, row]));
  const plan = planClustering([], rows, { ...DEFAULT_CLUSTERING_OPTIONS, threshold });
  const groups = plan.newEvents.filter((group) => group.memberIds.length > 1);

  console.log(`${rows.length} articles → ${plan.newEvents.length} sujets (seuil ${threshold}), dont ${groups.length} à plusieurs articles :`);
  for (const group of groups) {
    console.log('');
    for (const id of group.memberIds) {
      const row = byId.get(id);
      const mark = id === group.representativeId ? '★' : ' ';
      if (row !== undefined) console.log(` ${mark} [${row.sourceName}] ${row.title}`);
    }
  }
} finally {
  await client.close();
}
