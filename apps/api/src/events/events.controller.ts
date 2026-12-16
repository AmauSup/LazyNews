import { Controller, Get, Inject } from '@nestjs/common';
import { TodayEventsResponseSchema, type TodayEventsResponseJson } from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';
import { ENV, type Env } from '../config/env.js';
import { EventsRepository } from './events.repository.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

@Controller('events')
export class EventsController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly eventsRepository: EventsRepository,
  ) {}

  /** Sujets des dernières 24 h : une entrée par sujet, avec ses articles et son résumé. */
  @Get('today')
  async today(): Promise<TodayEventsResponseJson> {
    const since = new Date(Date.now() - ONE_DAY_MS);
    const events = await this.eventsRepository.findTodayEvents(since);
    return encodeResponse(TodayEventsResponseSchema, {
      since,
      summariesEnabled: this.env.MISTRAL_API_KEY !== undefined,
      events,
    });
  }
}
