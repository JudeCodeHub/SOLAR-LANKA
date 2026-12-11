import { z } from 'zod';

export const MembershipCreateSchema = z
  .object({
    userId: z.string().uuid(),
    role: z.enum(['company_admin', 'sales', 'technician']),
  })
  .strict();
export type MembershipCreate = z.infer<typeof MembershipCreateSchema>;
