import { z } from 'zod';

/** Ported from the FastAPI backend's `app/api/schemas/pagination.py`. */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MAX_OFFSET = 10_000;

export const PaginationSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  offset: z.coerce.number().int().min(0).max(MAX_OFFSET).default(0),
});
export type PaginationParams = z.infer<typeof PaginationSchema>;

export function pageResponse<T>(
  params: PaginationParams,
  total: number,
  items: T[],
) {
  return { limit: params.limit, offset: params.offset, total, items };
}
