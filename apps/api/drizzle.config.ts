import { defineConfig } from 'drizzle-kit';
import { loadDotEnv, parseEnv } from './src/config/env.js';

loadDotEnv();
const env = parseEnv(process.env);

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: env.DATABASE_URL },
  strict: true,
});
