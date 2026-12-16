import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type Result, type SourceId } from '@lazynews/shared';
import { and, asc, count, eq, gte, inArray } from 'drizzle-orm';
import type { Repository } from '../common/repository.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { articles, sources, type NewSourceRow, type SourceRow } from '../db/schema.js';

/**
 * Colonnes qu'on a le droit d'écrire.
 * OMIT : `id` et `createdAt` sont attribués par la base (defaultRandom, defaultNow).
 */
export type SourceWrite = Omit<NewSourceRow, 'id' | 'createdAt'>;

/**
 * Modification partielle.
 * PARTIAL : chaque colonne devient facultative ; seules celles fournies sont modifiées.
 */
export type SourcePatch = Partial<SourceWrite>;

/**
 * Ligne de la liste des médias.
 * PICK : seulement les colonnes utiles, plus une statistique calculée en SQL.
 */
export type SourceWithStats = Pick<SourceRow, 'id' | 'name' | 'isActive'> & {
  readonly articlesLast24h: number;
};

/** Erreurs métier d'une écriture (union de littéraux). */
export type SourceWriteError = 'NOT_FOUND' | 'DUPLICATE_FEED_URL';

@Injectable()
export class SourcesRepository implements Repository<SourceRow, SourceId> {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Tous les médias, par ordre alphabétique (contrat Repository<T>). */
  findAll(): Promise<SourceRow[]> {
    return this.db.select().from(sources).orderBy(asc(sources.name));
  }

  /** Un média par son identifiant, ou null (contrat Repository<T>). */
  async findById(id: SourceId): Promise<SourceRow | null> {
    const [source] = await this.db.select().from(sources).where(eq(sources.id, id));
    return source ?? null;
  }

  /** Sources actives, éventuellement limitées à une liste d'identifiants. */
  findActive(ids?: readonly SourceId[]): Promise<SourceRow[]> {
    return this.db
      .select()
      .from(sources)
      .where(
        and(
          eq(sources.isActive, true),
          ids === undefined ? undefined : inArray(sources.id, [...ids]),
        ),
      );
  }

  /** Tous les médias, avec le nombre d'articles publiés depuis `since`. */
  findAllWithStats(since: Date): Promise<SourceWithStats[]> {
    return this.db
      .select({
        id: sources.id,
        name: sources.name,
        isActive: sources.isActive,
        articlesLast24h: count(articles.id),
      })
      .from(sources)
      .leftJoin(articles, and(eq(articles.sourceId, sources.id), gte(articles.publishedAt, since)))
      .groupBy(sources.id)
      .orderBy(asc(sources.name));
  }

  /** Crée un média ; refuse une URL de flux déjà enregistrée. */
  async create(input: SourceWrite): Promise<Result<SourceRow, Extract<SourceWriteError, 'DUPLICATE_FEED_URL'>>> {
    const [created] = await this.db
      .insert(sources)
      .values(input)
      .onConflictDoNothing({ target: sources.feedUrl })
      .returning();
    return created === undefined ? err('DUPLICATE_FEED_URL') : ok(created);
  }

  /** Modifie seulement les colonnes fournies. */
  async update(id: SourceId, patch: SourcePatch): Promise<Result<SourceRow, SourceWriteError>> {
    try {
      const [updated] = await this.db.update(sources).set(patch).where(eq(sources.id, id)).returning();
      return updated === undefined ? err('NOT_FOUND') : ok(updated);
    } catch (error: unknown) {
      if (isUniqueViolation(error)) return err('DUPLICATE_FEED_URL');
      throw error;
    }
  }
}

/** Code PostgreSQL 23505 (violation d'unicité), éventuellement enveloppé par Drizzle dans `cause`. */
function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === '23505') return true;
  return 'cause' in error && isUniqueViolation(error.cause);
}
