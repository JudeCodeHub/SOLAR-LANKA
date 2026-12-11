import { z } from 'zod';

import { PaginationSchema } from '../common/pagination.js';

export const NotificationQuerySchema = PaginationSchema.extend({
  unreadOnly: z.coerce.boolean().default(false),
}).strict();
export type NotificationQuery = z.infer<typeof NotificationQuerySchema>;

export const PreferencesInputSchema = z
  .object({
    remindersEnabled: z.boolean(),
    emailEnabled: z.boolean(),
  })
  .strict();
export type PreferencesInput = z.infer<typeof PreferencesInputSchema>;
