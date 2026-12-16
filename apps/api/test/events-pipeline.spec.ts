import { err, ok } from '@lazynews/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArticlesRepository } from '../src/articles/articles.repository.js';
import type { DbClient } from '../src/db/client.js';
import { sources } from '../src/db/schema.js';
import { EventsRepository } from '../src/events/events.repository.js';
import { EventsService } from '../src/events/events.service.js';
import type { ParsedArticle } from '../src/feeds/feed-reader.service.js';
import type { EventSummarizer } from '../src/summaries/mistral.client.js';
import { SummaryService } from '../src/summaries/summary.service.js';
import { resetTestDb, setupTestDb } from './helpers/test-db.js';

const now = new Date();
const hoursAgo = (h: number): Date => new Date(now.getTime() - h * 3_600_000);

function article(guid: string, title: string, publishedAt: Date): ParsedArticle {
  return { guid, title, lead: null, url: `https://exemple.fr/${guid}`, publishedAt };
}

/** Test d'intégration : regroupement en base puis lecture des sujets du jour. */
describe('Sujets du jour (regroupement en base)', () => {
  let client: DbClient;
  let articlesRepository: ArticlesRepository;
  let eventsRepository: EventsRepository;
  let eventsService: EventsService;

  beforeAll(async () => {
    client = await setupTestDb();
    articlesRepository = new ArticlesRepository(client.db);
    eventsRepository = new EventsRepository(client.db);
    eventsService = new EventsService(eventsRepository);
  });
  beforeEach(() => resetTestDb(client));
  afterAll(() => client.close());

  async function createSource(name: string) {
    const [source] = await client.db
      .insert(sources)
      .values({ name, feedUrl: `https://${name}.exemple.fr/rss` })
      .returning();
    if (source === undefined) throw new Error('Source non créée');
    return source;
  }

  it('regroupe, trie les sujets par nombre de médias, et ne regroupe pas deux fois', async () => {
    const monde = await createSource('monde');
    const rfi = await createSource('rfi');

    await articlesRepository.insertNew(monde.id, [
      article('m1', 'Hommage national à Ginette Kolinka : le RN, parti de la mémoire outragée', hoursAgo(3)),
      article('m2', 'Quotas de pêche : accord européen', hoursAgo(1)),
    ]);
    await articlesRepository.insertNew(rfi.id, [
      article('r1', 'Hommage national à Ginette Kolinka : le RN défend sa participation', hoursAgo(2)),
    ]);

    expect(await eventsService.clusterRecent(now)).toEqual({ assigned: 3, eventsCreated: 2 });
    // Relancer ne change rien : tous les articles ont déjà un sujet
    expect(await eventsService.clusterRecent(now)).toEqual({ assigned: 0, eventsCreated: 0 });

    const events = await eventsRepository.findTodayEvents(hoursAgo(24));
    expect(events).toHaveLength(2);

    const [kolinka, peche] = events;
    // Sujet couvert par 2 médias d'abord, même s'il est moins récent
    expect(kolinka?.sources.map((s) => s.name).sort()).toEqual(['monde', 'rfi']);
    expect(kolinka?.articles.map((a) => a.title)).toHaveLength(2);
    expect(kolinka?.summary).toEqual({ status: 'pending' });
    // Un seul média : pas de résumé prévu
    expect(peche?.summary).toBeNull();
  });

  it('rattache un article arrivé plus tard au sujet existant', async () => {
    const monde = await createSource('monde');
    const rfi = await createSource('rfi');
    await articlesRepository.insertNew(monde.id, [
      article('m1', 'Affaire Patrick Bruel : la justice relance l’enquête pour viol', hoursAgo(5)),
    ]);
    await eventsService.clusterRecent(now);

    await articlesRepository.insertNew(rfi.id, [
      article('r1', 'Patrick Bruel : la cour d’appel demande l’instruction des faits de viol', hoursAgo(1)),
    ]);
    expect(await eventsService.clusterRecent(now)).toEqual({ assigned: 1, eventsCreated: 0 });

    const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
    expect(event?.articles).toHaveLength(2);
    expect(event?.lastPublishedAt).toEqual(hoursAgo(1));
  });

  describe('résumés (faux client Mistral)', () => {
    async function seedSharedEvent() {
      const monde = await createSource('monde');
      const rfi = await createSource('rfi');
      await articlesRepository.insertNew(monde.id, [
        article('m1', 'Hommage national à Ginette Kolinka : le RN, parti de la mémoire outragée', hoursAgo(3)),
      ]);
      await articlesRepository.insertNew(rfi.id, [
        article('r1', 'Hommage national à Ginette Kolinka : le RN défend sa participation', hoursAgo(2)),
      ]);
      await eventsService.clusterRecent(now);
    }

    it('enregistre le résumé et le titre proposés par Mistral', async () => {
      await seedSharedEvent();
      const received: number[] = [];
      const fake: EventSummarizer = {
        summarizeEvent: (articles) => {
          received.push(articles.length);
          return Promise.resolve(ok({ title: 'Polémique autour de l’hommage à Ginette Kolinka', summary: 'Résumé.' }));
        },
      };

      expect(await new SummaryService(fake, eventsRepository).summarizePending()).toEqual({ generated: 1, failed: 0 });
      expect(received).toEqual([2]);

      const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
      expect(event?.title).toBe('Polémique autour de l’hommage à Ginette Kolinka');
      expect(event?.summary).toMatchObject({ status: 'ready', text: 'Résumé.' });

      // Rien de nouveau dans le sujet : pas de second appel
      expect(await new SummaryService(fake, eventsRepository).summarizePending()).toEqual({ generated: 0, failed: 0 });
    });

    it('passe en « failed » avec la raison quand Mistral échoue', async () => {
      await seedSharedEvent();
      const failing: EventSummarizer = {
        summarizeEvent: () => Promise.resolve(err({ kind: 'HTTP', status: 429, body: '' })),
      };

      expect(await new SummaryService(failing, eventsRepository).summarizePending()).toEqual({ generated: 0, failed: 1 });
      const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
      expect(event?.summary).toEqual({
        status: 'failed',
        reason: 'Mistral a répondu HTTP 429 (limite de requêtes)',
        attempts: 1,
      });
    });

    it('ne fait rien sans clé Mistral', async () => {
      await seedSharedEvent();
      expect(await new SummaryService(null, eventsRepository).summarizePending()).toEqual({ generated: 0, failed: 0 });
    });
  });
});
