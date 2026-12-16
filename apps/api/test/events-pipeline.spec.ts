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
import { UsageRepository } from '../src/summaries/usage.repository.js';
import { resetTestDb, setupTestDb } from './helpers/test-db.js';

const now = new Date();
const hoursAgo = (h: number): Date => new Date(now.getTime() - h * 3_600_000);

function article(guid: string, title: string, publishedAt: Date): ParsedArticle {
  return { guid, title, lead: null, url: `https://exemple.fr/${guid}`, category: 'autre', publishedAt };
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
    let usageRepository: UsageRepository;
    beforeAll(() => {
      usageRepository = new UsageRepository(client.db);
    });
    const service = (mistral: EventSummarizer | null, dailyTokenBudget = 100_000): SummaryService =>
      new SummaryService(mistral, eventsRepository, usageRepository, { dailyTokenBudget });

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

    const succeeding = (received: number[] = []): EventSummarizer => ({
      model: 'faux-modele',
      summarizeEvent: (articles) => {
        received.push(articles.length);
        return Promise.resolve(
          ok({
            summary: { title: 'Polémique autour de l’hommage à Ginette Kolinka', summary: 'Résumé.' },
            usage: { promptTokens: 900, completionTokens: 100 },
          }),
        );
      },
    });

    it('enregistre le résumé, le titre et la consommation', async () => {
      await seedSharedEvent();
      const received: number[] = [];

      expect(await service(succeeding(received)).summarizePending()).toEqual({
        generated: 1,
        failed: 0,
        stoppedBy: 'done',
      });
      expect(received).toEqual([2]);

      const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
      expect(event?.title).toBe('Polémique autour de l’hommage à Ginette Kolinka');
      expect(event?.summary).toMatchObject({ status: 'ready', text: 'Résumé.' });

      const usage = await service(succeeding()).usageToday();
      expect(usage).toMatchObject({ calls: 1, promptTokens: 900, completionTokens: 100 });
      expect(usage.estimatedCostUsd).toBeCloseTo((900 * 0.15 + 100 * 0.6) / 1_000_000);

      // Rien de nouveau dans le sujet : pas de second appel
      expect(await service(succeeding(received)).summarizePending()).toMatchObject({ generated: 0 });
      expect(received).toEqual([2]);
    });

    it('passe en « failed » avec la raison quand Mistral échoue', async () => {
      await seedSharedEvent();
      const failing: EventSummarizer = {
        model: 'faux-modele',
        summarizeEvent: () => Promise.resolve(err({ kind: 'HTTP', status: 503, body: '' })),
      };

      expect(await service(failing).summarizePending()).toMatchObject({ generated: 0, failed: 1 });
      const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
      expect(event?.summary).toEqual({ status: 'failed', reason: 'Mistral a répondu HTTP 503', attempts: 1 });
    });

    it('sur un 429, s’arrête sans pénaliser le sujet', async () => {
      await seedSharedEvent();
      const limited: EventSummarizer = {
        model: 'faux-modele',
        summarizeEvent: () => Promise.resolve(err({ kind: 'RATE_LIMITED', retryAfterSeconds: 30 })),
      };

      expect(await service(limited).summarizePending()).toEqual({ generated: 0, failed: 0, stoppedBy: 'rate-limited' });
      const [event] = await eventsRepository.findTodayEvents(hoursAgo(24));
      expect(event?.summary).toEqual({ status: 'pending' });
    });

    it('ne dépasse pas le budget quotidien', async () => {
      await seedSharedEvent();
      await usageRepository.record(
        (await eventsRepository.findTodayEvents(hoursAgo(24)))[0]?.id ?? fail(),
        'faux-modele',
        { promptTokens: 5_000, completionTokens: 0 },
      );
      expect(await service(succeeding(), 5_000).summarizePending()).toEqual({
        generated: 0,
        failed: 0,
        stoppedBy: 'budget-exhausted',
      });
    });

    it('ne fait rien sans clé Mistral', async () => {
      await seedSharedEvent();
      expect(await service(null).summarizePending()).toEqual({ generated: 0, failed: 0, stoppedBy: 'disabled' });
    });
  });
});

function fail(): never {
  throw new Error('Donnée de test manquante');
}
