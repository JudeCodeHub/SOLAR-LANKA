import { z } from 'zod';

export const InviteAcceptSchema = z
  .object({ code: z.string().trim().min(6).max(32) })
  .strict();
export type InviteAccept = z.infer<typeof InviteAcceptSchema>;

/** A Sri Lankan mobile number, typed as 07X or +947X, kept as +947X. */
export const InviteCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    mobile: z
      .string()
      .transform((value) => value.replace(/[\s-]/g, ''))
      .pipe(
        z
          .string()
          .regex(/^(\+94|0)7\d{8}$/, 'Enter a valid mobile number.')
          .transform((value) => value.replace(/^0/, '+94')),
      ),
  })
  .strict();
export type InviteCreate = z.infer<typeof InviteCreateSchema>;
