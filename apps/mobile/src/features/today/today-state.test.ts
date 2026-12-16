import { err, ok, type ArticleId, type SourceId, type TodayArticle } from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import { errorMessage, toScreenState } from './today-state';

const since = new Date('2026-12-15T12:00:00.000Z');

const article: TodayArticle = {
  // Dans un test, on fabrique des identifiants avec une assertion explicite :
  // en production, ils ne peuvent venir que du schéma zod.
  id: '0b6c1a8e-5f7d-4c2b-9a1e-3d4f5a6b7c8d' as ArticleId,
  title: 'Titre',
  lead: null,
  url: 'https://exemple.fr/1',
  publishedAt: new Date('2026-12-16T09:00:00.000Z'),
  source: { id: '5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e' as SourceId, name: 'Journal' },
};

describe("État de l'écran « Articles du jour »", () => {
  it('passe en « vide » quand la liste est vide', () => {
    expect(toScreenState(ok({ since, articles: [] }))).toEqual({ status: 'empty' });
  });

  it('passe en « succès » avec les articles', () => {
    expect(toScreenState(ok({ since, articles: [article] }))).toEqual({
      status: 'success',
      articles: [article],
    });
  });

  it('passe en « erreur » avec un message lisible', () => {
    const state = toScreenState(err({ kind: 'NETWORK', message: 'Network request failed' }));
    expect(state.status).toBe('error');
    if (state.status !== 'error') return;
    expect(errorMessage(state.error)).toContain('Impossible de joindre le serveur');
  });
});
