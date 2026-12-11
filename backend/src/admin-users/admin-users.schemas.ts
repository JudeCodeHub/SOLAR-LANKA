import { z } from 'zod';

export const AccountStatusUpdateSchema = z
  .object({ isSuspended: z.boolean() })
  .strict();
export type AccountStatusUpdate = z.infer<typeof AccountStatusUpdateSchema>;
