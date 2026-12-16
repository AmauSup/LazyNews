import { Injectable } from '@nestjs/common';
import {
  err,
  ok,
  type Article,
  type FeedError,
  type ItemRejectionReason,
  type Result,
} from '@lazynews/shared';
import Parser from 'rss-parser';
import { categorize } from './categorize.js';
import { FeedItemSchema } from './feed-item.schema.js';
import { htmlToPlainText } from './html-to-text.js';

/** Article prêt à être enregistré : les champs d'Article qui viennent du flux. */
export type ParsedArticle = Pick<Article, 'title' | 'lead' | 'url' | 'guid' | 'category' | 'publishedAt'>;

/** Entrée écartée, avec sa raison typée. */
export interface RejectedItem {
  readonly reason: ItemRejectionReason;
  readonly title: string | null;
}

/** Résultat d'une lecture réussie : articles valides + entrées écartées. */
export interface FeedReadOutcome {
  readonly articles: readonly ParsedArticle[];
  readonly rejected: readonly RejectedItem[];
}

const FETCH_TIMEOUT_MS = 10_000;

@Injectable()
export class FeedReaderService {
  private readonly parser = new Parser();

  /** Télécharge puis analyse un flux. Ne lève jamais : toute erreur est dans le Result. */
  async readFeed(feedUrl: string): Promise<Result<FeedReadOutcome, FeedError>> {
    const download = await this.download(feedUrl);
    if (!download.ok) return download;
    return this.parseXml(download.value);
  }

  /** Analyse un document XML déjà téléchargé (utilisé directement par les tests). */
  async parseXml(xml: string): Promise<Result<FeedReadOutcome, FeedError>> {
    let items: readonly unknown[];
    try {
      const feed = await this.parser.parseString(xml);
      items = feed.items;
    } catch (error: unknown) {
      return err({ code: 'INVALID_XML', message: describe(error) });
    }

    const articles: ParsedArticle[] = [];
    const rejected: RejectedItem[] = [];
    for (const raw of items) {
      const parsed = toParsedArticle(raw);
      if (parsed.ok) articles.push(parsed.value);
      else rejected.push(parsed.error);
    }
    return ok({ articles, rejected });
  }

  private async download(feedUrl: string): Promise<Result<string, FeedError>> {
    try {
      const response = await fetch(feedUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LazyNews/0.1; RSS reader)' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        return err({ code: 'FEED_UNREACHABLE', message: `HTTP ${response.status}` });
      }
      return ok(await response.text());
    } catch (error: unknown) {
      return err({ code: 'FEED_UNREACHABLE', message: describe(error) });
    }
  }
}

/** Valide une entrée brute du flux et la transforme en article, ou explique son rejet. */
function toParsedArticle(raw: unknown): Result<ParsedArticle, RejectedItem> {
  const parsed = FeedItemSchema.safeParse(raw);
  if (!parsed.success) {
    return err({ reason: 'INVALID_ENTRY', title: titleOf(raw) });
  }
  const item = parsed.data;
  // Règle métier : un article sans date ne peut pas être classé dans « aujourd'hui »
  if (item.isoDate === undefined) {
    return err({ reason: 'MISSING_DATE', title: item.title });
  }
  return ok({
    title: item.title,
    lead: htmlToPlainText(item.content ?? item.summary),
    url: item.link,
    guid: item.guid ?? item.link,
    category: categorize({ url: item.link, title: item.title, rssCategories: item.categories }),
    publishedAt: new Date(item.isoDate),
  });
}

/** Récupère un titre lisible pour les logs, sans faire confiance à la forme de l'entrée. */
function titleOf(raw: unknown): string | null {
  if (typeof raw === 'object' && raw !== null && 'title' in raw && typeof raw.title === 'string') {
    return raw.title;
  }
  return null;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
