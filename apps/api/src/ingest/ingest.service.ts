import { Injectable, Logger } from '@nestjs/common';
import type { IngestResponse, SourceId, SourceIngestReport } from '@lazynews/shared';
import { ArticlesRepository } from '../articles/articles.repository.js';
import type { SourceRow } from '../db/schema.js';
import { FeedReaderService } from '../feeds/feed-reader.service.js';
import { SourcesRepository } from '../sources/sources.repository.js';
import { EventsService } from '../events/events.service.js';
import { SummaryService } from '../summaries/summary.service.js';

@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);
  /** Lecture en cours : un second appel (cron + bouton) réutilise la même au lieu d'en lancer une autre. */
  private running: Promise<IngestResponse> | null = null;

  constructor(
    private readonly feedReader: FeedReaderService,
    private readonly sourcesRepository: SourcesRepository,
    private readonly articlesRepository: ArticlesRepository,
    private readonly eventsService: EventsService,
    private readonly summaryService: SummaryService,
  ) {}

  /**
   * Lit toutes les sources actives en parallèle (l'échec d'une source n'arrête pas les autres),
   * puis regroupe les nouveaux articles en sujets et lance leurs résumés.
   */
  ingestAllActive(): Promise<IngestResponse> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Lit les sources demandées, ou toutes les sources actives si aucune liste n'est donnée. */
  ingest(sourceIds?: readonly SourceId[]): Promise<IngestResponse> {
    return sourceIds === undefined ? this.ingestAllActive() : this.run(sourceIds);
  }

  private async run(sourceIds?: readonly SourceId[]): Promise<IngestResponse> {
    const startedAt = new Date();
    const activeSources = await this.sourcesRepository.findActive(sourceIds);
    const reports = await Promise.all(activeSources.map((source) => this.ingestSource(source)));
    const inserted = reports.reduce(
      (total, report) => total + (report.status === 'success' ? report.inserted : 0),
      0,
    );
    this.logger.log(`${activeSources.length} source(s) lue(s), ${inserted} nouvel(s) article(s)`);
    // Les nouveaux articles sont aussitôt regroupés en sujets (rapide, local)…
    const clustering = await this.eventsService.clusterRecent();
    // …puis résumés par Mistral en arrière-plan (lent, réseau) : la réponse n'attend pas
    this.summaryService.summarizeInBackground();
    return { startedAt, finishedAt: new Date(), sources: reports, clustering };
  }

  async ingestSource(source: SourceRow): Promise<SourceIngestReport> {
    const result = await this.feedReader.readFeed(source.feedUrl);
    if (!result.ok) {
      this.logger.warn(`${source.name} : ${result.error.code} (${result.error.message})`);
      return {
        status: 'failure',
        sourceId: source.id,
        sourceName: source.name,
        error: result.error,
      };
    }
    const { articles, rejected } = result.value;
    const inserted = await this.articlesRepository.insertNew(source.id, articles);
    return {
      status: 'success',
      sourceId: source.id,
      sourceName: source.name,
      found: articles.length,
      inserted,
      rejected: rejected.length,
    };
  }
}
