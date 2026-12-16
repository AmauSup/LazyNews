import type { ArticleId, Category, SourceId, TodayArticle } from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import { categorize } from '../src/feeds/categorize.js';
import { majorityCategory } from '../src/events/events.repository.js';

describe('categorize', () => {
  it('utilise d’abord les balises <category> du flux (20 Minutes, RFI)', () => {
    expect(
      categorize({
        url: 'https://www.20minutes.fr/monde/ukraine/4270354-direct',
        title: 'Guerre en Ukraine',
        rssCategories: ['Économie', 'Monde'],
      }),
    ).toBe('economie');
  });

  it('se rabat sur la rubrique de l’URL (Le Monde, Libération)', () => {
    expect(
      categorize({
        url: 'https://www.liberation.fr/international/amerique/au-g20-donald-trump-20261216_2ZMY/',
        title: 'Au G20, Donald Trump impose ses termes',
        rssCategories: [],
      }),
    ).toBe('international');
    expect(
      categorize({ url: 'https://www.lemonde.fr/idees/article/2026/12/16/x.html', title: 'Tribune', rssCategories: [] }),
    ).toBe('opinion');
  });

  it('classe les émissions et chroniques en « opinion »', () => {
    expect(
      categorize({
        url: 'https://www.radiofrance.fr/franceinter/podcasts/la-chronique-de-samuel-jensky',
        title: 'Harry Potter : quand la magie se brise',
        rssCategories: [],
      }),
    ).toBe('opinion');
  });

  it('utilise les mots-clés du titre en dernier recours', () => {
    expect(
      categorize({
        url: 'https://www.rfi.fr/fr/france/20261216-marine-le-pen',
        title: 'Présidentielle : Marine Le Pen chahutée à La Réunion',
        rssCategories: ['France'],
      }),
    ).toBe('politique');
  });

  it('renvoie « autre » sans aucun indice', () => {
    expect(categorize({ url: 'https://exemple.fr/a/1', title: 'Un titre', rssCategories: [] })).toBe('autre');
  });
});

describe('majorityCategory', () => {
  const art = (category: Category, i: number): TodayArticle => ({
    id: `00000000-0000-4000-8000-00000000000${String(i)}` as ArticleId,
    title: 't',
    lead: null,
    url: 'https://exemple.fr',
    category,
    publishedAt: new Date(),
    source: { id: '00000000-0000-4000-8000-000000000009' as SourceId, name: 's' },
  });

  it('préfère une rubrique d’actualité aux chroniques, même minoritaire', () => {
    expect(majorityCategory([art('opinion', 1), art('opinion', 2), art('politique', 3)])).toBe('politique');
  });
  it('garde « opinion » si le sujet n’est fait que de chroniques', () => {
    expect(majorityCategory([art('opinion', 1), art('autre', 2), art('opinion', 3)])).toBe('opinion');
  });
});
