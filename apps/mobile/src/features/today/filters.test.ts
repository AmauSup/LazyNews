import type { ArticleId, Category, EventId, SourceId, SourceSummary, TodayEvent } from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import { applyFilters, availableSources, categoryCounts, DEFAULT_FILTERS } from './filters';

const monde: SourceSummary = { id: '5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e' as SourceId, name: 'Le Monde' };
const rfi: SourceSummary = { id: '6f3e0d5c-2b4a-4f7e-9c8d-0a1b2c3d4e5f' as SourceId, name: 'RFI' };

let n = 0;
/** Sujet de test minimal (identifiants forcés : en production, ils viennent du schéma zod). */
function event(category: Category, sources: readonly SourceSummary[]): TodayEvent {
  n++;
  const publishedAt = new Date('2026-12-16T09:00:00.000Z');
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as EventId,
    title: `Sujet ${String(n)}`,
    lead: null,
    category,
    lastPublishedAt: publishedAt,
    sources: [...sources],
    articles: sources.map((source, i) => ({
      id: `10000000-0000-4000-8000-${String(n * 10 + i).padStart(12, '0')}` as ArticleId,
      title: 'Titre',
      lead: null,
      url: 'https://exemple.fr',
      category,
      publishedAt,
      source,
    })),
    summary: null,
  };
}

describe('filtres de l’écran', () => {
  const politique = event('politique', [monde, rfi]);
  const sport = event('sport', [monde]);
  const chronique = event('opinion', [rfi]);
  const all = [politique, sport, chronique];

  it('« À la une » écarte les chroniques et sépare sujets multi-médias et brèves', () => {
    expect(applyFilters(all, DEFAULT_FILTERS)).toEqual({ headlines: [politique], briefs: [sport] });
  });

  it('filtre par rubrique, y compris « Chroniques & idées »', () => {
    const filtered = applyFilters(all, { ...DEFAULT_FILTERS, category: { kind: 'category', category: 'opinion' } });
    expect(filtered).toEqual({ headlines: [], briefs: [chronique] });
  });

  it('filtre par média', () => {
    const filtered = applyFilters(all, { ...DEFAULT_FILTERS, source: { kind: 'source', sourceId: rfi.id } });
    expect(filtered).toEqual({ headlines: [politique], briefs: [] });
  });

  it('compte les rubriques et liste les médias présents', () => {
    expect(categoryCounts(all)).toEqual([
      { category: 'politique', count: 1 },
      { category: 'sport', count: 1 },
      { category: 'opinion', count: 1 },
    ]);
    expect(availableSources(all).map((s) => s.name)).toEqual(['Le Monde', 'RFI']);
  });
});
