import { z } from 'zod';

import { DEFAULT_TIMEZONE, MAX_SLOTS } from './site-visit-rules.js';

/** Ported from the FastAPI backend's `app/api/schemas/site_visits.py`. */
export const PurposeSchema = z.enum([
  'survey',
  'installation',
  'inspection',
  'repair',
]);

const helperIds = z.array(z.string().uuid()).max(5).default([]);

const SlotInputSchema = z
  .object({ startsAt: z.string(), endsAt: z.string() })
  .strict();

export const SiteVisitCreateSchema = z
  .object({
    timezone: z.string().max(64).default(DEFAULT_TIMEZONE),
    slots: z.array(SlotInputSchema).min(1).max(MAX_SLOTS),
    note: z.string().max(1000).nullable().default(null),
    purpose: PurposeSchema.default('survey'),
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
  .object({
    slotId: z.string().uuid(),
    technicianId: z.string().uuid(),
    helperIds,
    purpose: PurposeSchema.optional(),
  })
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

/** A visit the office arranges itself, for example by telephone. */
export const BookSchema = z
  .object({
    purpose: PurposeSchema,
    startsAt: z.string(),
    endsAt: z.string(),
    technicianId: z.string().uuid(),
    helperIds,
    note: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type Book = z.infer<typeof BookSchema>;

export const MoveSchema = z
  .object({
    startsAt: z.string(),
    endsAt: z.string(),
    technicianId: z.string().uuid(),
    helperIds,
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();
export type Move = z.infer<typeof MoveSchema>;

export const StaffCancelSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();

export const CalendarQuerySchema = z.object({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
});
export type CalendarQuery = z.infer<typeof CalendarQuerySchema>;

export const AvailabilityQuerySchema = z.object({
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  excludeVisitId: z.string().uuid().optional(),
});
export type AvailabilityQuery = z.infer<typeof AvailabilityQuerySchema>;
