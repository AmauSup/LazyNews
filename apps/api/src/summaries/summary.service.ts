import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, ok, type MistralUsageResponse } from '@lazynews/shared';
import { EventsRepository } from '../events/events.repository.js';
import { describeMistralError, type EventSummarizer } from './mistral.client.js';
import { needsSummary, nextSummaryState, summaryStateToColumns } from './summary-state.js';
import { startOfUtcDay, UsageRepository } from './usage.repository.js';

/** Jeton d'injection : un client Mistral, ou null si aucune clé n'est configurée. */
export const MISTRAL = Symbol('MISTRAL');
/** Jeton d'injection des réglages (séparés de Env pour rester simples à fournir dans les tests). */
export const SUMMARY_OPTIONS = Symbol('SUMMARY_OPTIONS');

export interface SummaryOptions {
  /** Tokens (entrée + sortie) autorisés par jour UTC */
  readonly dailyTokenBudget: number;
}

/** Résumés générés au maximum par passage (maîtrise des coûts). */
const MAX_SUMMARIES_PER_RUN = 10;
const SUMMARY_WINDOW_MS = 24 * 3_600_000;
/** Tarifs publics de mistral-small, en dollars par million de tokens */
const PRICE_PER_MILLION = { prompt: 0.15, completion: 0.6 } as const;

/** Pourquoi un passage s'est arrêté (union de littéraux, pour les journaux et les tests). */
export type StopReason = 'done' | 'disabled' | 'rate-limited' | 'budget-exhausted';

export interface SummaryReport {
  readonly generated: number;
  readonly failed: number;
  readonly stoppedBy: StopReason;
}

@Injectable()
export class SummaryService {
  private readonly logger = new Logger(SummaryService.name);
  private running: Promise<SummaryReport> | null = null;

  constructor(
    @Inject(MISTRAL) private readonly mistral: EventSummarizer | null,
    private readonly eventsRepository: EventsRepository,
    private readonly usageRepository: UsageRepository,
    @Inject(SUMMARY_OPTIONS) private readonly options: SummaryOptions,
  ) {}

  /** Lance les résumés sans attendre la fin (appelé après chaque lecture des flux). */
  summarizeInBackground(): void {
    this.summarizePending().catch((error: unknown) => {
      this.logger.error('Échec des résumés', error instanceof Error ? error.stack : String(error));
    });
  }

  summarizePending(): Promise<SummaryReport> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Consommation du jour, pour GET /summaries/usage. */
  async usageToday(now: Date = new Date()): Promise<MistralUsageResponse> {
    const day = startOfUtcDay(now);
    const usage = await this.usageRepository.usageSince(day);
    return {
      enabled: this.mistral !== null,
      model: this.mistral?.model ?? 'aucun',
      day: day.toISOString().slice(0, 10),
      ...usage,
      dailyTokenBudget: this.options.dailyTokenBudget,
      estimatedCostUsd:
        (usage.promptTokens * PRICE_PER_MILLION.prompt + usage.completionTokens * PRICE_PER_MILLION.completion) /
        1_000_000,
    };
  }

  private async run(): Promise<SummaryReport> {
    // Le type `EventSummarizer | null` oblige à traiter l'absence de clé
    const { mistral } = this;
    if (mistral === null) return { generated: 0, failed: 0, stoppedBy: 'disabled' };

    const now = new Date();
    const since = new Date(now.getTime() - SUMMARY_WINDOW_MS);
    const candidates = (await this.eventsRepository.findForSummary(since))
      .filter(needsSummary)
      .slice(0, MAX_SUMMARIES_PER_RUN);

    const usage = await this.usageRepository.usageSince(startOfUtcDay(now));
    let tokensUsed = usage.promptTokens + usage.completionTokens;
    let generated = 0;
    let failed = 0;
    let stoppedBy: StopReason = 'done';

    for (const event of candidates) {
      if (tokensUsed >= this.options.dailyTokenBudget) {
        stoppedBy = 'budget-exhausted';
        break;
      }
      const articles = await this.eventsRepository.findArticlesOfEvent(event.id);
      const result = await mistral.summarizeEvent(articles);

      // 429 : ce n'est pas la faute du sujet, on ne compte pas d'échec et on réessaiera au prochain passage
      if (!result.ok && result.error.kind === 'RATE_LIMITED') {
        stoppedBy = 'rate-limited';
        this.logger.warn(describeMistralError(result.error));
        break;
      }
      if (result.ok && result.value.usage !== null) {
        await this.usageRepository.record(event.id, mistral.model, result.value.usage);
        tokensUsed += result.value.usage.promptTokens + result.value.usage.completionTokens;
      }

      const outcome = result.ok ? ok(result.value.summary.summary) : err(describeMistralError(result.error));
      const next = nextSummaryState(event.state, outcome, new Date());
      await this.eventsRepository.updateEvent(event.id, {
        ...summaryStateToColumns(next),
        // Même en cas d'échec, on note la taille : pas de nouvel essai tant que le sujet ne grossit pas
        summarizedArticleCount: event.articleCount,
        ...(result.ok ? { headline: result.value.summary.title } : {}),
      });

      if (result.ok) generated++;
      else {
        failed++;
        this.logger.warn(`Résumé impossible (${event.id}) : ${describeMistralError(result.error)}`);
      }
    }

    if (stoppedBy === 'budget-exhausted') {
      this.logger.warn(`Budget quotidien Mistral atteint (${this.options.dailyTokenBudget} tokens)`);
    }
    if (candidates.length > 0) {
      this.logger.log(`${generated} résumé(s) généré(s), ${failed} échec(s), arrêt : ${stoppedBy}`);
    }
    return { generated, failed, stoppedBy };
  }
}
