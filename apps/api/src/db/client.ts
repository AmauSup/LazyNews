import { Pool as NeonPool } from '@neondatabase/serverless';
import { drizzle as drizzleNeon, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import { migrate as migrateNeon } from 'drizzle-orm/neon-serverless/migrator';
import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate as migrateNodePg } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema.js';

/**
 * Type commun aux deux pilotes : les dépôts n'utilisent que l'API Drizzle
 * de PostgreSQL (select, insert, transaction…), quel que soit le transport.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Connexion, en union discriminée sur `driver` :
 * - `node-postgres` : connexion TCP classique (port 5432), pour Docker en local ;
 * - `neon-websocket` : pilote Neon via WebSocket sur le port 443, qui passe
 *   aussi sur les réseaux où le port 5432 est bloqué (école, entreprise).
 * `db` est commun ; `native` garde le type exact du pilote (utile au migrateur).
 */
export type DbClient =
  | { readonly driver: 'node-postgres'; readonly db: Database; readonly native: NodePgDatabase<typeof schema>; readonly close: () => Promise<void> }
  | { readonly driver: 'neon-websocket'; readonly db: Database; readonly native: NeonDatabase<typeof schema>; readonly close: () => Promise<void> };

export type DbDriver = DbClient['driver'];

export function driverFor(databaseUrl: string): DbDriver {
  return new URL(databaseUrl).hostname.endsWith('.neon.tech') ? 'neon-websocket' : 'node-postgres';
}

/** Crée une connexion à partir de DATABASE_URL : même code pour Docker et pour Neon. */
export function createDbClient(databaseUrl: string): DbClient {
  const driver = driverFor(databaseUrl);
  switch (driver) {
    case 'node-postgres': {
      const pool = new pg.Pool({ connectionString: databaseUrl });
      const native = drizzleNodePg(pool, { schema });
      return { driver, db: native, native, close: () => pool.end() };
    }
    case 'neon-websocket': {
      // Node ≥ 22 fournit WebSocket nativement : aucun paquet `ws` nécessaire
      const pool = new NeonPool({ connectionString: databaseUrl });
      const native = drizzleNeon(pool, { schema });
      return { driver, db: native, native, close: () => pool.end() };
    }
  }
}

/** Applique les migrations avec le migrateur propre à chaque pilote (switch exhaustif). */
export async function runMigrations(client: DbClient, migrationsFolder: string): Promise<void> {
  switch (client.driver) {
    case 'node-postgres':
      await migrateNodePg(client.native, { migrationsFolder });
      return;
    case 'neon-websocket':
      await migrateNeon(client.native, { migrationsFolder });
      return;
  }
}
