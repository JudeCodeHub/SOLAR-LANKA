import { z } from 'zod';

import { MAX_AMOUNT } from '../common/limits.js';

/** Ported from the FastAPI backend's `app/api/schemas/site_visit_work.py`. */
export const CompleteBodySchema = z
  .object({
    summary: z.string().min(1).max(2000),
    outcome: z
      .enum(['completed', 'customer_unavailable', 'follow_up_needed'])
      .default('completed'),
  })
  .strict();
export type CompleteBody = z.infer<typeof CompleteBodySchema>;

/** Only the office sets what a repair is charged. */
export const CompanyCompleteBodySchema = CompleteBodySchema.extend({
  charge: z.number().min(1).max(MAX_AMOUNT).multipleOf(0.01).nullable().default(null),
});
export type CompanyCompleteBody = z.infer<typeof CompanyCompleteBodySchema>;

export const NoteBodySchema = z
  .object({ body: z.string().min(1).max(2000) })
  .strict();
export type NoteBody = z.infer<typeof NoteBodySchema>;
