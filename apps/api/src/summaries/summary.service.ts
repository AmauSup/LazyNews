import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, ok } from '@lazynews/shared';
import { EventsRepository } from '../events/events.repository.js';
import { describeMistralError, type EventSummarizer } from './mistral.client.js';
import { needsSummary, nextSummaryState, summaryStateToColumns } from './summary-state.js';

/** Jeton d'injection : un client Mistral, ou null si aucune clé n'est configurée. */
export const MISTRAL = Symbol('MISTRAL');

/** Résumés générés au maximum par passage (maîtrise des coûts). */
const MAX_SUMMARIES_PER_RUN = 10;
const SUMMARY_WINDOW_MS = 24 * 3_600_000;

export interface SummaryReport {
  readonly generated: number;
  readonly failed: number;
}

@Injectable()
export class SummaryService {
  private readonly logger = new Logger(SummaryService.name);
  private running: Promise<SummaryReport> | null = null;

  constructor(
    @Inject(MISTRAL) private readonly mistral: EventSummarizer | null,
    private readonly eventsRepository: EventsRepository,
  ) {}

  /** Lance les résumés sans attendre la fin (appelé après chaque lecture des flux). */
  summarizeInBackground(): void {
    this.summarizePending().catch((error: unknown) => {
      this.logger.error('Échec des résumés', error instanceof Error ? error.stack : error);
    });
  }

  summarizePending(): Promise<SummaryReport> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<SummaryReport> {
    // Le type `EventSummarizer | null` oblige à traiter l'absence de clé
    const { mistral } = this;
    if (mistral === null) return { generated: 0, failed: 0 };

    const since = new Date(Date.now() - SUMMARY_WINDOW_MS);
    const candidates = (await this.eventsRepository.findForSummary(since))
      .filter(needsSummary)
      .slice(0, MAX_SUMMARIES_PER_RUN);

    let generated = 0;
    let failed = 0;
    for (const event of candidates) {
      const articles = await this.eventsRepository.findArticlesOfEvent(event.id);
      const result = await mistral.summarizeEvent(articles);
      const outcome = result.ok ? ok(result.value.summary) : err(describeMistralError(result.error));
      const next = nextSummaryState(event.state, outcome, new Date());

      await this.eventsRepository.updateEvent(event.id, {
        ...summaryStateToColumns(next),
        // Même en cas d'échec, on note la taille : pas de nouvel essai tant que le sujet ne grossit pas
        summarizedArticleCount: event.articleCount,
        ...(result.ok ? { title: result.value.title } : {}),
      });

      if (result.ok) generated++;
      else {
        failed++;
        this.logger.warn(`Résumé impossible (${event.id}) : ${describeMistralError(result.error)}`);
      }
    }
    if (candidates.length > 0) this.logger.log(`${generated} résumé(s) généré(s), ${failed} échec(s)`);
    return { generated, failed };
  }
}
