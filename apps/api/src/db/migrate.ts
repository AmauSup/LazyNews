// Applique les migrations du dossier drizzle/ sur la base pointée par DATABASE_URL.
import { fileURLToPath } from 'node:url';
import { loadDotEnv, parseEnv } from '../config/env.js';
import { createDbClient, runMigrations } from './client.js';

loadDotEnv();
const env = parseEnv(process.env);
const client = createDbClient(env.DATABASE_URL);
try {
  await runMigrations(client, fileURLToPath(new URL('../../drizzle', import.meta.url)));
  console.log('Migrations appliquées.');
} finally {
  await client.close();
}
