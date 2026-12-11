import { Controller, Get, Header, Param, Query } from '@nestjs/common';

import { ArticleListQuerySchema } from './education.schemas.js';
import type { ArticleListQuery } from './education.schemas.js';
import { EducationService } from './education.service.js';

/** Ported from the FastAPI backend's `app/api/routes/education.py` (`public_router`). */
@Controller('education')
export class EducationController {
  constructor(private readonly education: EducationService) {}

  @Get('categories')
  @Header('Cache-Control', 'no-store')
  async categories() {
    return this.education.listCategories();
  }

  @Get('articles')
  @Header('Cache-Control', 'no-store')
  async articles(
    @Query({ schema: ArticleListQuerySchema }) query: ArticleListQuery,
  ) {
    return this.education.listArticles(query);
  }

  @Get('articles/:slug')
  @Header('Cache-Control', 'no-store')
  async article(@Param('slug') slug: string) {
    return this.education.readArticle(slug);
  }
}
