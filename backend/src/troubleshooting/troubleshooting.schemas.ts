import { z } from 'zod';

/** Ported from the FastAPI backend's `app/api/schemas/troubleshooting.py`. */
export const LookupQuerySchema = z
  .object({
    model: z.string().max(100).optional(),
    productId: z.string().uuid().optional(),
    code: z.string().max(64).optional(),
  })
  .strict();
export type LookupQuery = z.infer<typeof LookupQuerySchema>;

export const ReferenceWriteSchema = z
  .object({
    productId: z.string().uuid(),
    code: z
      .string()
      .max(64)
      .nullable()
      .default(null)
      .transform((value) => value?.trim() || null),
    title: z
      .string()
      .min(1)
      .max(200)
      .transform((value) => value.trim() || ''),
    steps: z
      .array(
        z
          .string()
          .transform((value) => value.trim())
          .refine(
            (value) => value.length > 0 && value.length <= 500,
            'Each step needs text of at most 500 characters',
          ),
      )
      .min(1)
      .max(10),
    safetyLevel: z.enum(['safe_observation', 'hazard']),
    hazardWarning: z
      .string()
      .max(1000)
      .nullable()
      .default(null)
      .transform((value) => value?.trim() || null),
    sourceTitle: z.string().trim().min(1).max(300),
    sourceUrl: z.string().url(),
    sourcePage: z.string().max(64).nullable().default(null),
    verifiedOn: z
      .string()
      .regex(
        /^\d{4}-\d{2}-\d{2}$/,
        'verifiedOn must be an ISO date (YYYY-MM-DD)',
      )
      .nullable()
      .default(null),
    isSample: z.boolean().default(true),
  })
  .strict();
export type ReferenceWrite = z.infer<typeof ReferenceWriteSchema>;
