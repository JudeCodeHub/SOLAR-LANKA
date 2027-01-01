import { z } from 'zod';

import { PaginationSchema } from '../common/pagination.js';
import { EMAIL_KINDS } from './office-events.js';

export const APPS = ['company_web', 'customer_app', 'technician_app'] as const;
export const AppSchema = z.object({ app: z.enum(APPS) }).strict();
export type AppInput = z.infer<typeof AppSchema>;

export const NotificationQuerySchema = PaginationSchema.extend({
  unreadOnly: z.coerce.boolean().default(false),
  app: z.enum(APPS).optional(),
  /** The id of the last item already shown. */
  cursor: z.uuid().optional(),
}).strict();
export type NotificationQuery = z.infer<typeof NotificationQuerySchema>;

export const PreferencesInputSchema = z
  .object({
    remindersEnabled: z.boolean(),
    emailEnabled: z.boolean(),
    /** Left out, the saved choice stays. */
    mutedKinds: z.array(z.enum(EMAIL_KINDS)).optional(),
    mutedScreenKinds: z.array(z.enum(EMAIL_KINDS)).optional(),
  })
  .strict();
export type PreferencesInput = z.infer<typeof PreferencesInputSchema>;
