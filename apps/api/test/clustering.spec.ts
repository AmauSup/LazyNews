import type { ArticleId, EventId } from '@lazynews/shared';
import { describe, expect, it } from 'vitest';
import { planClustering, type ClusterArticle } from '../src/events/clustering/plan-clustering.js';
import { tokenize } from '../src/events/clustering/tokenize.js';

const at = (iso: string): Date => new Date(iso);
let counter = 0;
/** Fabrique un article de test (identifiant forcé : dans le code, il vient de la base). */
function article(title: string, publishedAt = at('2026-12-16T08:00:00Z'), lead: string | null = null): ClusterArticle {
  counter++;
  return { id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}` as ArticleId, title, lead, publishedAt };
}

describe('tokenize', () => {
  it('retire accents, mots vides et années, et ramène les mots à une racine commune', () => {
    expect(tokenize("Guerre en Ukraine : les Ukrainiens face à l'hiver 2026")).toEqual([
      'guerre',
      'ukrain',
      'ukrain',
      'hiver',
    ]);
  });
});

describe('planClustering', () => {
  it('regroupe les articles de médias différents sur le même sujet', () => {
    const a = article('Hommage national à Ginette Kolinka : Macron appelle le RN à la décence');
    const b = article('Hommage à Ginette Kolinka : le RN défend sa participation');
    const c = article('Quotas de pêche : accord européen pour 2027');

    const plan = planClustering([], [a, b, c]);

    expect(plan.joins).toEqual([]);
    expect(plan.newEvents.map((e) => e.memberIds)).toEqual([[a.id, b.id], [c.id]]);
  });

  it('rattache un nouvel article à un événement existant', () => {
    const eventId = '11111111-1111-4111-8111-111111111111' as EventId;
    const existing = [{ id: eventId, articles: [article('Patrick Bruel : la justice relance l’enquête pour viol')] }];
    const fresh = article('Affaire Patrick Bruel : la cour d’appel demande l’instruction des faits de viol');

    const plan = planClustering(existing, [fresh]);

    expect(plan.joins).toEqual([{ articleId: fresh.id, eventId }]);
    expect(plan.newEvents).toEqual([]);
    // L'événement a changé : son article représentatif est recalculé
    expect(plan.representatives.map((r) => r.eventId)).toEqual([eventId]);
  });

  it('sépare deux articles proches mais trop éloignés dans le temps', () => {
    const old = article('Marine Le Pen devant la Cour de cassation', at('2026-12-10T08:00:00Z'));
    const recent = article('Marine Le Pen : la Cour de cassation rend sa décision', at('2026-12-16T08:00:00Z'));

    expect(planClustering([], [old, recent]).newEvents).toHaveLength(2);
  });

  it("isole un article sans terme exploitable", () => {
    const empty = article('EN DIRECT');
    expect(planClustering([], [empty]).newEvents).toEqual([{ memberIds: [empty.id], representativeId: empty.id }]);
  });

  it('choisit comme représentatif un article avec chapô plutôt qu’un direct', () => {
    const live = article('EN DIRECT – Hommage à Ginette Kolinka : le RN s’entête');
    const withLead = article(
      'Hommage national à Ginette Kolinka : le RN défend sa participation',
      at('2026-12-16T08:30:00Z'),
      'La cérémonie en hommage à Ginette Kolinka a lieu jeudi aux Invalides.',
    );
    const [event] = planClustering([], [live, withLead]).newEvents;
    expect(event?.memberIds).toHaveLength(2);
    expect(event?.representativeId).toBe(withLead.id);
  });
});
