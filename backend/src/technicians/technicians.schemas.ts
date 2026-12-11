import { z } from 'zod';

/** Ported from the FastAPI backend's `app/api/schemas/technician.py`. */
export const AssignmentCreateSchema = z
  .object({ userId: z.string().uuid() })
  .strict();
export type AssignmentCreate = z.infer<typeof AssignmentCreateSchema>;
