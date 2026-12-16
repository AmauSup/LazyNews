import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { z } from 'zod';
import { loadDotEnv } from '../../src/config/env.js';
import { createDbClient, type DbClient } from '../../src/db/client.js';

const TestEnvSchema = z.object({
  TEST_DATABASE_URL: z
    .url({ protocol: /^postgres(ql)?$/ })
    .default('postgres://lazynews:lazynews@localhost:5432/lazynews_test'),
});

/** Connexion à la base de test, migrée et vidée. */
export async function setupTestDb(): Promise<DbClient> {
  loadDotEnv();
  const { TEST_DATABASE_URL } = TestEnvSchema.parse(process.env);
  const client = createDbClient(TEST_DATABASE_URL);
  await migrate(client.db, {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  });
  return client;
}

export async function resetTestDb(client: DbClient): Promise<void> {
  await client.db.execute(sql`TRUNCATE articles, events, sources RESTART IDENTITY CASCADE`);
}
