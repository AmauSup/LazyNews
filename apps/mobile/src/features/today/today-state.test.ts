import {
  err,
  ok,
  type ArticleId,
  type EventId,
  type SourceId,
  type SummaryState,
  type TodayEvent,
} from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import { errorMessage, startReload, summaryDisplay, toScreenState } from './today-state';

const since = new Date('2026-12-15T12:00:00.000Z');
const monde = { id: '5e2d9c4b-1a3f-4e6d-8b7c-9f0a1b2c3d4e' as SourceId, name: 'Le Monde' };
const rfi = { id: '6f3e0d5c-2b4a-4f7e-9c8d-0a1b2c3d4e5f' as SourceId, name: 'RFI' };

/** Fabrique un sujet de test (identifiants forcés : en production, ils viennent du schéma zod). */
function event(summary: SummaryState | null, lead: string | null = 'Chapô'): TodayEvent {
  const publishedAt = new Date('2026-12-16T09:00:00.000Z');
  return {
    id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' as EventId,
    title: 'Sujet',
    lead,
    category: 'politique',
    lastPublishedAt: publishedAt,
    sources: summary === null ? [monde] : [monde, rfi],
    articles: [
      {
        id: '0b6c1a8e-5f7d-4c2b-9a1e-3d4f5a6b7c8d' as ArticleId,
        title: 'Titre',
        lead,
        url: 'https://exemple.fr/1',
        category: 'politique',
        publishedAt,
        source: monde,
      },
    ],
    summary,
  };
}

describe("État de l'écran « Sujets du jour »", () => {
  it('passe en « vide » quand il n’y a aucun sujet', () => {
    expect(toScreenState(ok({ since, summariesEnabled: true, events: [] }))).toEqual({ status: 'empty' });
  });

  it('passe en « succès » avec les sujets', () => {
    const events = [event(null)];
    expect(toScreenState(ok({ since, summariesEnabled: false, events }))).toEqual({
      status: 'success',
      events,
      summariesEnabled: false,
      refreshing: false,
    });
  });

  it('passe en « erreur » avec un message lisible', () => {
    const state = toScreenState(err({ kind: 'NETWORK', message: 'Network request failed' }));
    expect(state.status).toBe('error');
    if (state.status !== 'error') return;
    expect(errorMessage(state.error)).toContain('Impossible de joindre le serveur');
  });
});

describe('startReload', () => {
  it('garde la liste affichée pendant un rechargement', () => {
    const shown = toScreenState(ok({ since, summariesEnabled: true, events: [event(null)] }));
    expect(startReload(shown)).toMatchObject({ status: 'success', refreshing: true });
  });
  it('affiche le chargement s’il n’y avait pas de liste', () => {
    expect(startReload({ status: 'empty' })).toEqual({ status: 'loading' });
  });
});

describe('summaryDisplay', () => {
  const generatedAt = new Date();

  it('affiche le résumé quand il est prêt', () => {
    expect(summaryDisplay(event({ status: 'ready', text: 'Résumé', generatedAt }), true)).toEqual({
      kind: 'summary',
      text: 'Résumé',
    });
  });
  it('annonce un résumé en attente seulement si les résumés sont activés', () => {
    expect(summaryDisplay(event({ status: 'pending' }), true).kind).toBe('notice');
    expect(summaryDisplay(event({ status: 'pending' }), false)).toEqual({ kind: 'lead', text: 'Chapô' });
  });
  it('se rabat sur le chapô pour un seul média ou un échec', () => {
    expect(summaryDisplay(event(null), true)).toEqual({ kind: 'lead', text: 'Chapô' });
    expect(summaryDisplay(event({ status: 'failed', reason: 'x', attempts: 1 }), true).kind).toBe('lead');
    expect(summaryDisplay(event(null, null), true)).toEqual({ kind: 'none' });
  });
});
