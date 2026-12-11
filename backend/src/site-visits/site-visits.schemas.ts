import { z } from 'zod';

import { DEFAULT_TIMEZONE, MAX_SLOTS } from './site-visit-rules.js';

/** Ported from the FastAPI backend's `app/api/schemas/site_visits.py`. */
const SlotInputSchema = z
  .object({ startsAt: z.string(), endsAt: z.string() })
  .strict();

export const SiteVisitCreateSchema = z
  .object({
    timezone: z.string().max(64).default(DEFAULT_TIMEZONE),
    slots: z.array(SlotInputSchema).min(1).max(MAX_SLOTS),
    note: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type SiteVisitCreate = z.infer<typeof SiteVisitCreateSchema>;

export const RescheduleSchema = z
  .object({
    slots: z.array(SlotInputSchema).min(1).max(MAX_SLOTS),
    note: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type Reschedule = z.infer<typeof RescheduleSchema>;

export const ConfirmSchema = z
  .object({ slotId: z.string().uuid(), technicianId: z.string().uuid() })
  .strict();
export type Confirm = z.infer<typeof ConfirmSchema>;

export const ProposeSchema = z
  .object({
    slots: z.array(SlotInputSchema).min(1).max(MAX_SLOTS),
    technicianId: z.string().uuid(),
  })
  .strict();
export type Propose = z.infer<typeof ProposeSchema>;

export const AcceptSchema = z.object({ slotId: z.string().uuid() }).strict();
export type Accept = z.infer<typeof AcceptSchema>;

export const CancelSchema = z
  .object({ reason: z.string().max(1000).nullable().default(null) })
  .strict();
export type Cancel = z.infer<typeof CancelSchema>;
