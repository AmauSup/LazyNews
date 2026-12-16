import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { ENV, type Env } from '../config/env.js';
import { IngestService } from './ingest.service.js';

/**
 * Lecture automatique de toutes les sources actives (par défaut toutes les
 * 30 minutes, réglable via INGEST_CRON). Plus tard : BullMQ + Redis.
 */
@Injectable()
export class IngestScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(IngestScheduler.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly ingestService: IngestService,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV === 'test') return;
    const job = CronJob.from({
      cronTime: this.env.INGEST_CRON,
      onTick: () => this.tick(),
      start: true,
    });
    this.schedulerRegistry.addCronJob('ingest', job);
    this.logger.log(`Lecture des flux planifiée : « ${this.env.INGEST_CRON} »`);
  }

  private async tick(): Promise<void> {
    try {
      await this.ingestService.ingestAllActive();
    } catch (error: unknown) {
      // Une erreur (base indisponible…) ne doit pas arrêter les prochaines exécutions
      this.logger.error('Échec de la lecture planifiée', error instanceof Error ? error.stack : error);
    }
  }
}
