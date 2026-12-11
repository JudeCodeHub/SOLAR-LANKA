import { z } from 'zod';

/** Ported from the FastAPI backend's `app/api/schemas/support.py`. */
export const SupportCaseCreateSchema = z
  .object({
    installationId: z.string().uuid(),
    productId: z.string().uuid().nullable().default(null),
    symptom: z.string().trim().min(1, 'Describe what you see').max(2000),
    observedCode: z
      .string()
      .max(64)
      .nullable()
      .default(null)
      .transform((value) => value?.trim() || null),
    unsafeNow: z.boolean().default(false),
  })
  .strict();
export type SupportCaseCreate = z.infer<typeof SupportCaseCreateSchema>;

export const StatusChangeSchema = z
  .object({
    to: z.enum(['open', 'in_progress', 'resolved', 'closed']),
    body: z.string().max(2000).nullable().default(null),
  })
  .strict();
export type StatusChange = z.infer<typeof StatusChangeSchema>;

export const UpdateCreateSchema = z
  .object({
    body: z.string().trim().min(1, 'Write the update first').max(2000),
    // Company staff and technicians choose; customers' messages are always shared.
    shared: z.boolean().default(true),
  })
  .strict();
export type UpdateCreate = z.infer<typeof UpdateCreateSchema>;

export const AssignmentCreateSchema = z
  .object({ userId: z.string().uuid() })
  .strict();
export type AssignmentCreate = z.infer<typeof AssignmentCreateSchema>;
