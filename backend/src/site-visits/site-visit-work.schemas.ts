import { z } from 'zod';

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

export const NoteBodySchema = z
  .object({ body: z.string().min(1).max(2000) })
  .strict();
export type NoteBody = z.infer<typeof NoteBodySchema>;
