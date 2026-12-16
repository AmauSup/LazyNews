import { Controller, Get } from '@nestjs/common';
import { TodayArticlesResponseSchema, type TodayArticlesResponseJson } from '@lazynews/shared';
import { encodeResponse } from '../common/encode-response.js';
import { ArticlesRepository } from './articles.repository.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

@Controller('articles')
export class ArticlesController {
  constructor(private readonly articlesRepository: ArticlesRepository) {}

  /** Articles des dernières 24 h, du plus récent au plus ancien. */
  @Get('today')
  async today(): Promise<TodayArticlesResponseJson> {
    const since = new Date(Date.now() - ONE_DAY_MS);
    const articles = await this.articlesRepository.findPublishedSince(since);
    return encodeResponse(TodayArticlesResponseSchema, { since, articles });
  }
}
