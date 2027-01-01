import { z } from 'zod';

import { PaginationSchema } from '../common/pagination.js';
import { EMAIL_KINDS } from './office-events.js';

export const NotificationQuerySchema = PaginationSchema.extend({
  unreadOnly: z.coerce.boolean().default(false),
}).strict();
export type NotificationQuery = z.infer<typeof NotificationQuerySchema>;

export const PreferencesInputSchema = z
  .object({
    remindersEnabled: z.boolean(),
    emailEnabled: z.boolean(),
    /** Left out, the saved choice stays. */
    mutedKinds: z.array(z.enum(EMAIL_KINDS)).optional(),
  })
  .strict();
export type PreferencesInput = z.infer<typeof PreferencesInputSchema>;
