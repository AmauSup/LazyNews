import { Inject, Injectable } from '@nestjs/common';
import type { EventId } from '@lazynews/shared';
import { count, gte, sum } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { mistralUsage } from '../db/schema.js';
import type { TokenUsage } from './mistral.client.js';

export interface DailyUsage {
  readonly calls: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
}

/** Début du jour UTC (le budget est remis à zéro à minuit UTC). */
export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

@Injectable()
export class UsageRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async record(eventId: EventId, model: string, usage: TokenUsage): Promise<void> {
    await this.db.insert(mistralUsage).values({ eventId, model, ...usage });
  }

  async usageSince(since: Date): Promise<DailyUsage> {
    const [row] = await this.db
      .select({
        calls: count(),
        // sum() renvoie une chaîne (numeric PostgreSQL) ou null : on convertit explicitement
        promptTokens: sum(mistralUsage.promptTokens).mapWith(Number),
        completionTokens: sum(mistralUsage.completionTokens).mapWith(Number),
      })
      .from(mistralUsage)
      .where(gte(mistralUsage.createdAt, since));
    return {
      calls: row?.calls ?? 0,
      promptTokens: row?.promptTokens ?? 0,
      completionTokens: row?.completionTokens ?? 0,
    };
  }
}
