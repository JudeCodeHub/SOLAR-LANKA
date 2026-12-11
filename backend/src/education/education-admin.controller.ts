import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import {
  ArticleWriteSchema,
  CategoryWriteSchema,
} from './education.schemas.js';
import type { ArticleWrite, CategoryWrite } from './education.schemas.js';
import { EducationService } from './education.service.js';

const AdminArticlesQuerySchema = z
  .object({ status: z.string().optional() })
  .strict();

/** Ported from the FastAPI backend's `app/api/routes/education.py` (`admin_router`). */
@Controller('admin/education')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.CONTENT_MANAGE, Scope.PLATFORM)
export class EducationAdminController {
  constructor(private readonly education: EducationService) {}

  @Post('categories')
  async createCategory(
    @Body({ schema: CategoryWriteSchema }) body: CategoryWrite,
  ) {
    return this.education.createCategory(body);
  }

  @Put('categories/:categoryId')
  async editCategory(
    @Param('categoryId') categoryId: string,
    @Body({ schema: CategoryWriteSchema }) body: CategoryWrite,
  ) {
    return this.education.editCategory(categoryId, body);
  }

  @Get('articles')
  @Header('Cache-Control', 'no-store')
  async articles(
    @Query({ schema: AdminArticlesQuerySchema }) query: { status?: string },
  ) {
    return this.education.adminArticles(query.status);
  }

  @Get('articles/:articleId')
  @Header('Cache-Control', 'no-store')
  async article(@Param('articleId') articleId: string) {
    return this.education.adminArticle(articleId);
  }

  @Post('articles')
  async createArticle(
    @Body({ schema: ArticleWriteSchema }) body: ArticleWrite,
    @CurrentUser() editor: AppUser,
  ) {
    return this.education.createArticle(editor.id, body);
  }

  @Put('articles/:articleId')
  async editArticle(
    @Param('articleId') articleId: string,
    @Body({ schema: ArticleWriteSchema }) body: ArticleWrite,
  ) {
    return this.education.editArticle(articleId, body);
  }

  @Post('articles/:articleId/review')
  async review(
    @Param('articleId') articleId: string,
    @CurrentUser() editor: AppUser,
  ) {
    return this.education.review(articleId, editor.id);
  }

  @Post('articles/:articleId/publish')
  async publish(@Param('articleId') articleId: string) {
    return this.education.publish(articleId);
  }

  @Post('articles/:articleId/unpublish')
  async unpublish(@Param('articleId') articleId: string) {
    return this.education.unpublish(articleId);
  }

  @Post('articles/:articleId/archive')
  async archive(@Param('articleId') articleId: string) {
    return this.education.archive(articleId);
  }
}
