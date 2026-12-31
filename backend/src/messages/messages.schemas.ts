import { z } from 'zod';

export const PeopleQuerySchema = z.object({
  kind: z.enum(['customer', 'technician']).default('customer'),
});
export type PeopleQuery = z.infer<typeof PeopleQuerySchema>;

/** Sent as form fields beside an optional file, so the text may be absent. */
export const MessageSchema = z.object({
  body: z.string().max(2000).default(''),
});
export type MessageBody = z.infer<typeof MessageSchema>;

export const SavedReplySchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a title').max(80),
    body: z.string().trim().min(1, 'Enter the reply').max(2000),
  })
  .strict();
export type SavedReply = z.infer<typeof SavedReplySchema>;
