import { err, ok, type SummaryState } from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import {
  MAX_SUMMARY_ATTEMPTS,
  needsSummary,
  nextSummaryState,
  summaryStateFromColumns,
  summaryStateToColumns,
} from '../src/summaries/summary-state.js';

const now = new Date('2026-12-16T12:00:00.000Z');

describe('État du résumé', () => {
  it.each<SummaryState>([
    { status: 'pending' },
    { status: 'ready', text: 'Résumé.', generatedAt: now },
    { status: 'failed', reason: 'HTTP 500', attempts: 2 },
  ])('fait l’aller-retour union ↔ colonnes : %o', (state) => {
    expect(summaryStateFromColumns(summaryStateToColumns(state))).toEqual(state);
  });

  it('refuse un état « ready » incohérent venu de la base', () => {
    expect(() =>
      summaryStateFromColumns({ ...summaryStateToColumns({ status: 'pending' }), summaryStatus: 'ready' }),
    ).toThrow();
  });

  describe('transitions', () => {
    it('pending + succès → ready', () => {
      expect(nextSummaryState({ status: 'pending' }, ok('Texte'), now)).toEqual({
        status: 'ready',
        text: 'Texte',
        generatedAt: now,
      });
    });

    it('pending + échec → failed (1 tentative), puis failed + échec → 2 tentatives', () => {
      const first = nextSummaryState({ status: 'pending' }, err('HTTP 503'), now);
      expect(first).toEqual({ status: 'failed', reason: 'HTTP 503', attempts: 1 });
      expect(nextSummaryState(first, err('HTTP 429'), now)).toEqual({
        status: 'failed',
        reason: 'HTTP 429',
        attempts: 2,
      });
    });

    it('ready + échec → on garde l’ancien résumé', () => {
      const ready: SummaryState = { status: 'ready', text: 'Ancien', generatedAt: now };
      expect(nextSummaryState(ready, err('HTTP 500'), now)).toBe(ready);
    });
  });

  describe('needsSummary', () => {
    const base = { articleCount: 3, sourceCount: 2, summarizedArticleCount: 0 };

    it('ignore les sujets couverts par un seul média', () => {
      expect(needsSummary({ ...base, sourceCount: 1, state: { status: 'pending' } })).toBe(false);
    });
    it('régénère un résumé quand le sujet a grossi', () => {
      const state: SummaryState = { status: 'ready', text: 'x', generatedAt: now };
      expect(needsSummary({ ...base, summarizedArticleCount: 3, state })).toBe(false);
      expect(needsSummary({ ...base, summarizedArticleCount: 2, state })).toBe(true);
    });
    it(`abandonne après ${MAX_SUMMARY_ATTEMPTS} échecs`, () => {
      const state: SummaryState = { status: 'failed', reason: 'x', attempts: MAX_SUMMARY_ATTEMPTS };
      expect(needsSummary({ ...base, state })).toBe(false);
    });
  });
});
