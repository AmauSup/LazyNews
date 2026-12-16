import { assertNever, CreateSourceInputSchema, SourceIdSchema, UpdateSourceInputSchema } from '@lazynews/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArticlesRepository } from '../src/articles/articles.repository.js';
import type { DbClient } from '../src/db/client.js';
import { toSourcePatch } from '../src/sources/source.input-mapper.js';
import { SourcePresenter } from '../src/sources/source.presenter.js';
import { SourcesRepository } from '../src/sources/sources.repository.js';
import { resetTestDb, setupTestDb } from './helpers/test-db.js';

describe('DTO d’entrée des médias', () => {
  it('création : Omit — id et createdAt ne peuvent pas être fournis', () => {
    const result = CreateSourceInputSchema.safeParse({
      id: '5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e',
      name: 'La Croix',
      feedUrl: 'https://www.la-croix.com/feeds/rss/site.xml',
    });
    expect(result.success).toBe(false);
  });

  it('création : isActive vaut true par défaut', () => {
    expect(
      CreateSourceInputSchema.parse({ name: 'La Croix', feedUrl: 'https://www.la-croix.com/feeds/rss/site.xml' }),
    ).toEqual({ name: 'La Croix', feedUrl: 'https://www.la-croix.com/feeds/rss/site.xml', isActive: true });
  });

  it('modification : Partial — un seul champ suffit, un corps vide est refusé', () => {
    expect(UpdateSourceInputSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(UpdateSourceInputSchema.safeParse({}).success).toBe(false);
    expect(UpdateSourceInputSchema.safeParse({ feedUrl: 'pas une url' }).success).toBe(false);
  });

  it('toSourcePatch ne recopie que les champs fournis', () => {
    expect(toSourcePatch({ isActive: false })).toEqual({ isActive: false });
    expect(Object.keys(toSourcePatch({ name: 'X' }))).toEqual(['name']);
  });
});

describe('SourcePresenter', () => {
  it('ne recopie que les champs publics, même si la ligne en contient d’autres', () => {
    const row = {
      id: SourceIdSchema.parse('5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e'),
      name: 'Le Monde',
      feedUrl: 'https://www.lemonde.fr/rss/une.xml',
      isActive: true,
      createdAt: new Date('2026-12-16T08:00:00.000Z'),
      internalNote: 'ne doit pas fuiter',
    };
    // Pick<SourceRow, …> accepte un objet plus large : le presenter, lui, ne garde que les champs prévus
    const response = SourcePresenter.toResponse(row);
    expect(Object.keys(response).sort()).toEqual(['createdAt', 'feedUrl', 'id', 'isActive', 'name']);
  });
});

describe('SourcesRepository (base de test)', () => {
  let client: DbClient;
  let repository: SourcesRepository;

  beforeAll(async () => {
    client = await setupTestDb();
    repository = new SourcesRepository(client.db);
  });
  beforeEach(() => resetTestDb(client));
  afterAll(() => client.close());

  it('Repository<T> : findAll et findById', async () => {
    const created = await repository.create({ name: 'RFI', feedUrl: 'https://www.rfi.fr/fr/rss', isActive: true });
    if (!created.ok) throw new Error(created.error);
    expect((await repository.findAll()).map((s) => s.name)).toEqual(['RFI']);
    expect(await repository.findById(created.value.id)).toMatchObject({ name: 'RFI' });
    expect(await repository.findById(SourceIdSchema.parse('00000000-0000-4000-8000-000000000000'))).toBeNull();
  });

  it('crée un média puis refuse la même URL de flux', async () => {
    const input = { name: 'Le Monde', feedUrl: 'https://www.lemonde.fr/rss/une.xml', isActive: true };
    const created = await repository.create(input);
    expect(created).toMatchObject({ ok: true, value: { name: 'Le Monde', isActive: true } });
    expect(await repository.create({ ...input, name: 'Doublon' })).toEqual({ ok: false, error: 'DUPLICATE_FEED_URL' });
  });

  it('modifie seulement les champs fournis, et signale un média introuvable', async () => {
    const created = await repository.create({ name: 'RFI', feedUrl: 'https://www.rfi.fr/fr/rss', isActive: true });
    if (!created.ok) throw new Error(created.error);

    const updated = await repository.update(created.value.id, { isActive: false });
    expect(updated).toMatchObject({ ok: true, value: { name: 'RFI', isActive: false } });

    const other = await repository.create({ name: 'Autre', feedUrl: 'https://autre.exemple.fr/rss', isActive: true });
    if (!other.ok) throw new Error(other.error);
    expect(await repository.update(other.value.id, { feedUrl: 'https://www.rfi.fr/fr/rss' })).toEqual({
      ok: false,
      error: 'DUPLICATE_FEED_URL',
    });

    await client.db.execute('TRUNCATE sources CASCADE');
    expect(await repository.update(created.value.id, { name: 'X' })).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('liste les médias avec leurs articles des dernières 24 h', async () => {
    const created = await repository.create({ name: 'Le Monde', feedUrl: 'https://www.lemonde.fr/rss/une.xml', isActive: true });
    if (!created.ok) throw new Error(created.error);
    const now = Date.now();
    await new ArticlesRepository(client.db).insertNew(created.value.id, [
      { guid: 'a', title: 'Récent', lead: null, url: 'https://exemple.fr/a', category: 'autre', publishedAt: new Date(now - 3_600_000) },
      { guid: 'b', title: 'Ancien', lead: null, url: 'https://exemple.fr/b', category: 'autre', publishedAt: new Date(now - 48 * 3_600_000) },
    ]);

    const [row] = await repository.findAllWithStats(new Date(now - 24 * 3_600_000));
    expect(row && SourcePresenter.toListItem(row)).toEqual({
      id: created.value.id,
      name: 'Le Monde',
      isActive: true,
      articlesLast24h: 1,
    });
  });
});

describe('assertNever', () => {
  it('lève une erreur explicite si une valeur inattendue arrive à l’exécution', () => {
    const fromDatabase: unknown = 'archived';
    expect(() => assertNever(fromDatabase as never)).toThrow('Cas non traité : "archived"');
  });
});
