import { describe, expect, it } from 'vitest';
import { FeedReaderService } from '../src/feeds/feed-reader.service.js';
import { readFixture } from './helpers/fixtures.js';

describe('FeedReaderService', () => {
  const reader = new FeedReaderService();

  describe('flux valide', () => {
    it('renvoie tous les articles, validés et nettoyés', async () => {
      const result = await reader.parseXml(await readFixture('valid-feed'));

      // Le Result oblige à vérifier `ok` avant d'accéder à `value`
      if (!result.ok) throw new Error(`Échec inattendu : ${result.error.code}`);
      const { articles, rejected } = result.value;

      expect(rejected).toEqual([]);
      expect(articles).toHaveLength(3);
      expect(articles[0]).toEqual({
        title: 'Premier article',
        lead: 'Un chapô avec du HTML, des entités é&co et un lien.',
        url: 'https://exemple.fr/articles/1',
        guid: 'exemple-1',
        category: 'politique',
        publishedAt: new Date('2026-12-15T07:30:00.000Z'),
      });
    });

    it('utilise le lien comme guid et null comme chapô quand ils manquent', async () => {
      const result = await reader.parseXml(await readFixture('valid-feed'));
      if (!result.ok) throw new Error(result.error.code);

      const third = result.value.articles[2];
      expect(third?.guid).toBe('https://exemple.fr/articles/3');
      expect(third?.lead).toBeNull();
    });
  });

  describe('article sans date', () => {
    it("écarte les entrées sans date ou invalides et garde les autres", async () => {
      const result = await reader.parseXml(await readFixture('missing-date'));
      if (!result.ok) throw new Error(result.error.code);

      expect(result.value.articles.map((a) => a.title)).toEqual(['Article daté']);
      expect(result.value.rejected).toEqual([
        { reason: 'MISSING_DATE', title: 'Article sans date' },
        { reason: 'MISSING_DATE', title: 'Article à la date illisible' },
        { reason: 'INVALID_ENTRY', title: 'Article sans lien' },
      ]);
    });
  });

  describe('XML invalide', () => {
    it("renvoie l'erreur INVALID_XML sans lever d'exception", async () => {
      const result = await reader.parseXml(await readFixture('invalid'));

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe('INVALID_XML');
    });

    it("renvoie INVALID_XML pour un document qui n'est pas un flux", async () => {
      const result = await reader.parseXml('<html><body>Pas un flux</body></html>');
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_XML' } });
    });
  });

  describe('flux injoignable', () => {
    it('renvoie FEED_UNREACHABLE quand le serveur ne répond pas', async () => {
      const result = await reader.readFeed('http://127.0.0.1:9/flux.xml');
      expect(result).toMatchObject({ ok: false, error: { code: 'FEED_UNREACHABLE' } });
    });
  });
});
