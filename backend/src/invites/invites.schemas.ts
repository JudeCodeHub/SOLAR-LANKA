import { z } from 'zod';

export const InviteAcceptSchema = z
  .object({ code: z.string().trim().min(6).max(32) })
  .strict();
export type InviteAccept = z.infer<typeof InviteAcceptSchema>;
