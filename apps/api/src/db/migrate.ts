// Applique les migrations du dossier drizzle/ sur la base pointée par DATABASE_URL.
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadDotEnv, parseEnv } from '../config/env.js';
import { createDbClient } from './client.js';

loadDotEnv();
const env = parseEnv(process.env);
const client = createDbClient(env.DATABASE_URL);
try {
  await migrate(client.db, {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  });
  console.log('Migrations appliquées.');
} finally {
  await client.close();
}
