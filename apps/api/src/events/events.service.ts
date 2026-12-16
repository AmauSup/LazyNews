import { Injectable, Logger } from '@nestjs/common';
import { planClustering } from './clustering/plan-clustering.js';
import { EventsRepository } from './events.repository.js';

/** Fenêtre d'articles prise en compte pour le regroupement. */
const CLUSTERING_WINDOW_MS = 48 * 3_600_000;

export interface ClusteringReport {
  readonly assigned: number;
  readonly eventsCreated: number;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly eventsRepository: EventsRepository) {}

  /** Rattache les nouveaux articles aux sujets existants, ou crée de nouveaux sujets. */
  async clusterRecent(now: Date = new Date()): Promise<ClusteringReport> {
    const since = new Date(now.getTime() - CLUSTERING_WINDOW_MS);
    const { existing, pending } = await this.eventsRepository.findClusteringInput(since);
    if (pending.length === 0) return { assigned: 0, eventsCreated: 0 };

    const plan = planClustering(existing, pending);
    await this.eventsRepository.applyClusteringPlan(plan, [...existing.flatMap((e) => e.articles), ...pending]);

    const report = { assigned: pending.length, eventsCreated: plan.newEvents.length };
    this.logger.log(
      `${report.assigned} article(s) regroupé(s) : ${plan.joins.length} dans des sujets existants, ${report.eventsCreated} nouveau(x) sujet(s)`,
    );
    return report;
  }
}
