import { z } from 'zod';

import { PaginationSchema } from '../common/pagination.js';

/** Ported from the FastAPI backend's `app/api/schemas/education.py`. */
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SlugSchema = z.string().regex(SLUG_PATTERN).max(80);

export const ArticleListQuerySchema = PaginationSchema.extend({
  category: SlugSchema.optional(),
  search: z.string().optional(),
}).strict();
export type ArticleListQuery = z.infer<typeof ArticleListQuerySchema>;

export const CategoryWriteSchema = z
  .object({
    slug: SlugSchema,
    name: z.string().min(1).max(100),
    description: z.string().max(500).nullable().default(null),
    position: z.number().int().min(0).max(1000).default(0),
  })
  .strict();
export type CategoryWrite = z.infer<typeof CategoryWriteSchema>;

const SourceSchema = z
  .object({
    title: z.string().min(1).max(200),
    publisher: z.string().min(1).max(200),
    url: z.string().url(),
    accessedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

export const ArticleWriteSchema = z
  .object({
    categoryId: z.string().uuid(),
    slug: SlugSchema,
    title: z.string().min(1).max(200),
    summary: z.string().max(500).default(''),
    body: z.string().max(20_000).default(''),
    sources: z.array(SourceSchema).max(10).default([]),
    timeSensitive: z.boolean().default(false),
    validAsOf: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .default(null),
    reviewBy: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .default(null),
    isSample: z.boolean().default(true),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.timeSensitive &&
      (value.validAsOf === null ||
        value.reviewBy === null ||
        value.reviewBy <= value.validAsOf)
    ) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Time-sensitive content needs the date it is valid for and a later review date',
      });
    }
  });
export type ArticleWrite = z.infer<typeof ArticleWriteSchema>;
