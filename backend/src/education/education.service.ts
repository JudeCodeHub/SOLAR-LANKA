import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { pageResponse } from '../common/pagination.js';
import { pgError } from '../common/pg-error.js';
import * as schema from '../db/schema/index.js';
import { articles, educationCategories } from '../db/schema/index.js';
import type {
  ArticleListQuery,
  ArticleWrite,
  CategoryWrite,
} from './education.schemas.js';

const RELATED = 3;

type ArticleRow = typeof articles.$inferSelect;
type CategoryRow = typeof educationCategories.$inferSelect;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function summary(article: ArticleRow, category: CategoryRow) {
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    categorySlug: category.slug,
    categoryName: category.name,
    publishedAt: article.publishedAt,
    timeSensitive: article.timeSensitive,
    validAsOf: article.validAsOf,
    reviewOverdue: Boolean(
      article.timeSensitive && article.reviewBy && article.reviewBy < today(),
    ),
    isSample: article.isSample,
  };
}

function adminView(article: ArticleRow) {
  return {
    id: article.id,
    categoryId: article.categoryId,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    body: article.body,
    language: article.language,
    status: article.status,
    authorId: article.authorId,
    reviewerId: article.reviewerId,
    reviewedOn: article.reviewedOn,
    sources: article.sources,
    timeSensitive: article.timeSensitive,
    validAsOf: article.validAsOf,
    reviewBy: article.reviewBy,
    isSample: article.isSample,
    publishedAt: article.publishedAt,
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
  };
}

/** Ported from the FastAPI backend's `app/api/routes/education.py`. */
@Injectable()
export class EducationService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  // ---- public: published content only ----

  async listCategories() {
    const counts = await this.db
      .select({
        categoryId: articles.categoryId,
        count: sql<number>`count(*)`,
      })
      .from(articles)
      .where(eq(articles.status, 'published'))
      .groupBy(articles.categoryId);
    const byCategory = new Map(
      counts.map((row) => [row.categoryId, Number(row.count)]),
    );
    const rows = await this.db
      .select()
      .from(educationCategories)
      .orderBy(educationCategories.position, educationCategories.name);
    return rows.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      description: category.description,
      position: category.position,
      articleCount: byCategory.get(category.id) ?? 0,
    }));
  }

  /** Published articles, newest first; a search ranks title matches above text matches. */
  async listArticles(query: ArticleListQuery) {
    const conditions = [eq(articles.status, 'published')];
    if (query.category !== undefined) {
      conditions.push(eq(educationCategories.slug, query.category));
    }
    const hasSearch = query.search !== undefined && query.search.trim() !== '';
    if (hasSearch) {
      conditions.push(
        sql`articles.search @@ websearch_to_tsquery('english', ${query.search})`,
      );
    }
    const where = and(...conditions);

    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(articles)
      .innerJoin(
        educationCategories,
        eq(articles.categoryId, educationCategories.id),
      )
      .where(where);

    const orderBy = hasSearch
      ? [
          desc(
            sql`ts_rank(articles.search, websearch_to_tsquery('english', ${query.search}))`,
          ),
          desc(articles.publishedAt),
          articles.id,
        ]
      : [desc(articles.publishedAt), articles.id];

    const rows = await this.db
      .select({ article: articles, category: educationCategories })
      .from(articles)
      .innerJoin(
        educationCategories,
        eq(articles.categoryId, educationCategories.id),
      )
      .where(where)
      .orderBy(...orderBy)
      .limit(query.limit)
      .offset(query.offset);

    return pageResponse(
      query,
      Number(count),
      rows.map((row) => summary(row.article, row.category)),
    );
  }

  async readArticle(slug: string) {
    const [row] = await this.db
      .select({ article: articles, category: educationCategories })
      .from(articles)
      .innerJoin(
        educationCategories,
        eq(articles.categoryId, educationCategories.id),
      )
      .where(and(eq(articles.slug, slug), eq(articles.status, 'published')));
    // A draft, an archived article and one that never existed look the same.
    if (!row) throw new NotFoundException();
    const { article, category } = row;
    const others = await this.db
      .select()
      .from(articles)
      .where(
        and(
          eq(articles.categoryId, article.categoryId),
          eq(articles.status, 'published'),
          ne(articles.id, article.id),
        ),
      )
      .orderBy(desc(articles.publishedAt), articles.id)
      .limit(RELATED);
    return {
      ...summary(article, category),
      reviewedOn: article.reviewedOn,
      reviewBy: article.reviewBy,
      sources: article.sources,
      body: article.body,
      language: article.language,
      updatedAt: article.updatedAt,
      related: others.map((other) => summary(other, category)),
    };
  }

  // ---- platform administrators ----

  private async category(categoryId: string): Promise<CategoryRow> {
    const [row] = await this.db
      .select()
      .from(educationCategories)
      .where(eq(educationCategories.id, categoryId));
    if (!row) throw new NotFoundException();
    return row;
  }

  private async locked(articleId: string): Promise<ArticleRow> {
    const [row] = await this.db
      .select()
      .from(articles)
      .where(eq(articles.id, articleId))
      .for('update');
    if (!row) throw new NotFoundException();
    return row;
  }

  async createCategory(body: CategoryWrite) {
    const id = randomUUID();
    try {
      await this.db.insert(educationCategories).values({ id, ...body });
    } catch (error) {
      if (pgError(error)?.code === '23505') {
        throw new ConflictException(
          'Another category already uses that address.',
        );
      }
      throw error;
    }
    return { ...body, id, articleCount: 0 };
  }

  async editCategory(categoryId: string, body: CategoryWrite) {
    await this.category(categoryId);
    try {
      await this.db
        .update(educationCategories)
        .set(body)
        .where(eq(educationCategories.id, categoryId));
    } catch (error) {
      if (pgError(error)?.code === '23505') {
        throw new ConflictException(
          'Another category already uses that address.',
        );
      }
      throw error;
    }
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(articles)
      .where(
        and(
          eq(articles.categoryId, categoryId),
          eq(articles.status, 'published'),
        ),
      );
    return { ...body, id: categoryId, articleCount: Number(count) };
  }

  async adminArticles(status?: string) {
    const conditions =
      status && ['draft', 'published', 'archived'].includes(status)
        ? [eq(articles.status, status)]
        : [];
    const rows = await this.db
      .select()
      .from(articles)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(articles.updatedAt), articles.id)
      .limit(200);
    return rows.map(adminView);
  }

  async adminArticle(articleId: string) {
    const [row] = await this.db
      .select()
      .from(articles)
      .where(eq(articles.id, articleId));
    if (!row) throw new NotFoundException();
    return adminView(row);
  }

  async createArticle(authorId: string, body: ArticleWrite) {
    await this.category(body.categoryId);
    const id = randomUUID();
    try {
      await this.db.insert(articles).values({
        id,
        authorId,
        status: 'draft',
        language: 'en',
        categoryId: body.categoryId,
        slug: body.slug,
        title: body.title,
        summary: body.summary,
        body: body.body,
        sources: body.sources,
        timeSensitive: body.timeSensitive,
        validAsOf: body.validAsOf,
        reviewBy: body.reviewBy,
        isSample: body.isSample,
      });
    } catch (error) {
      if (pgError(error)?.code === '23505') {
        throw new ConflictException(
          'Another article already uses that address.',
        );
      }
      throw error;
    }
    const [row] = await this.db
      .select()
      .from(articles)
      .where(eq(articles.id, id));
    return adminView(row!);
  }

  async editArticle(articleId: string, body: ArticleWrite) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.status !== 'draft') {
        throw new ConflictException(
          'Only a draft can be edited. Move it back to a draft first.',
        );
      }
      await this.category(body.categoryId);
      try {
        await tx
          .update(articles)
          .set({
            categoryId: body.categoryId,
            slug: body.slug,
            title: body.title,
            summary: body.summary,
            body: body.body,
            sources: body.sources,
            timeSensitive: body.timeSensitive,
            validAsOf: body.validAsOf,
            reviewBy: body.reviewBy,
            isSample: body.isSample,
            // Any change to a draft needs a fresh review, so an old review never vouches for new words.
            reviewerId: null,
            reviewedOn: null,
          })
          .where(eq(articles.id, articleId));
      } catch (error) {
        if (pgError(error)?.code === '23505') {
          throw new ConflictException(
            'Another article already uses that address.',
          );
        }
        throw error;
      }
      const [updated] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId));
      return adminView(updated!);
    });
  }

  /** A second administrator vouches for the text as it stands; authors cannot review their own. */
  async review(articleId: string, editorId: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.status !== 'draft') {
        throw new ConflictException('Only a draft can be reviewed.');
      }
      if (row.authorId === editorId) {
        throw new ConflictException(
          'An article must be reviewed by someone other than its author.',
        );
      }
      if (
        !row.summary.trim() ||
        !row.body.trim() ||
        (row.sources as unknown[]).length === 0
      ) {
        throw new ConflictException(
          'Write the summary and text and name a source before reviewing.',
        );
      }
      await tx
        .update(articles)
        .set({ reviewerId: editorId, reviewedOn: today() })
        .where(eq(articles.id, articleId));
      const [updated] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId));
      return adminView(updated!);
    });
  }

  private async move(
    articleId: string,
    allowed: ReadonlySet<string>,
    target: 'draft' | 'published' | 'archived',
  ) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (!allowed.has(row.status)) {
        throw new ConflictException(
          `A ${row.status} article cannot move to ${target}.`,
        );
      }
      const update: Partial<ArticleRow> = { status: target };
      if (target === 'published') {
        if (!row.summary.trim() || !row.body.trim()) {
          throw new ConflictException(
            'Write a summary and the article text before publishing.',
          );
        }
        if ((row.sources as unknown[]).length === 0) {
          throw new ConflictException(
            'Name at least one source before publishing.',
          );
        }
        if (row.reviewerId === null || row.reviewedOn === null) {
          throw new ConflictException(
            'Another administrator must review it before it is published.',
          );
        }
        update.publishedAt = new Date().toISOString();
      } else {
        update.publishedAt = null;
      }
      await tx.update(articles).set(update).where(eq(articles.id, articleId));
      const [updated] = await tx
        .select()
        .from(articles)
        .where(eq(articles.id, articleId));
      return adminView(updated!);
    });
  }

  async publish(articleId: string) {
    return this.move(articleId, new Set(['draft']), 'published');
  }

  async unpublish(articleId: string) {
    return this.move(articleId, new Set(['published', 'archived']), 'draft');
  }

  async archive(articleId: string) {
    return this.move(articleId, new Set(['draft', 'published']), 'archived');
  }
}
