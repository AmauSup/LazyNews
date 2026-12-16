import { assertNever, type Result, type SummaryState } from '@lazynews/shared';
import type { EventRow } from '../db/schema.js';

/** Au-delà, un résumé en échec n'est plus retenté automatiquement. */
export const MAX_SUMMARY_ATTEMPTS = 3;

/** Colonnes de la table events qui stockent l'état du résumé « à plat ». */
export type SummaryColumns = Pick<
  EventRow,
  'summaryStatus' | 'summaryText' | 'summaryGeneratedAt' | 'summaryFailureReason' | 'summaryAttempts'
>;

/**
 * Base → union discriminée. Les contraintes CHECK garantissent la cohérence ;
 * si elle était violée malgré tout, on préfère une erreur franche à un état faux.
 */
export function summaryStateFromColumns(row: SummaryColumns): SummaryState {
  switch (row.summaryStatus) {
    case 'pending':
      return { status: 'pending' };
    case 'ready':
      if (row.summaryText === null || row.summaryGeneratedAt === null) {
        throw new Error('Résumé « ready » incomplet en base');
      }
      return { status: 'ready', text: row.summaryText, generatedAt: row.summaryGeneratedAt };
    case 'failed':
      if (row.summaryFailureReason === null) throw new Error('Résumé « failed » sans raison en base');
      return { status: 'failed', reason: row.summaryFailureReason, attempts: row.summaryAttempts };
    default:
      // Valeur venue de la base : never à la compilation, erreur explicite si l'enum évolue sans ce code
      return assertNever(row.summaryStatus);
  }
}

/** Union discriminée → colonnes : chaque état remet explicitement les autres champs à null. */
export function summaryStateToColumns(state: SummaryState): SummaryColumns {
  switch (state.status) {
    case 'pending':
      return { summaryStatus: 'pending', summaryText: null, summaryGeneratedAt: null, summaryFailureReason: null, summaryAttempts: 0 };
    case 'ready':
      return { summaryStatus: 'ready', summaryText: state.text, summaryGeneratedAt: state.generatedAt, summaryFailureReason: null, summaryAttempts: 0 };
    case 'failed':
      return { summaryStatus: 'failed', summaryText: null, summaryGeneratedAt: null, summaryFailureReason: state.reason, summaryAttempts: state.attempts };
  }
}

/**
 * Transition après une tentative de génération.
 * - succès → ready
 * - échec alors qu'un résumé existait → on garde l'ancien (mieux qu'aucun)
 * - échec sinon → failed, avec le compteur de tentatives incrémenté
 */
export function nextSummaryState(
  current: SummaryState,
  outcome: Result<string, string>,
  now: Date,
): SummaryState {
  if (outcome.ok) return { status: 'ready', text: outcome.value, generatedAt: now };
  switch (current.status) {
    case 'ready':
      return current;
    case 'pending':
      return { status: 'failed', reason: outcome.error, attempts: 1 };
    case 'failed':
      return { status: 'failed', reason: outcome.error, attempts: current.attempts + 1 };
  }
}

export interface SummaryCandidate {
  readonly state: SummaryState;
  readonly articleCount: number;
  readonly sourceCount: number;
  readonly summarizedArticleCount: number;
}

/** Un résumé n'a de sens que si plusieurs médias couvrent le sujet. */
export const MIN_SOURCES_FOR_SUMMARY = 2;

export function needsSummary(event: SummaryCandidate): boolean {
  if (event.sourceCount < MIN_SOURCES_FOR_SUMMARY) return false;
  switch (event.state.status) {
    case 'pending':
      return true;
    case 'ready':
      // Le sujet a grossi depuis le dernier résumé : on le régénère
      return event.articleCount > event.summarizedArticleCount;
    case 'failed':
      return event.state.attempts < MAX_SUMMARY_ATTEMPTS;
  }
}
