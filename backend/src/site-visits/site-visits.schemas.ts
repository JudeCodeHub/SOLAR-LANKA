import { z } from 'zod';

/** Ported from the FastAPI backend's `app/api/schemas/site_visits.py`. */
const helperIds = z.array(z.string().uuid()).max(5).default([]);

export const CancelSchema = z
  .object({ reason: z.string().max(1000).nullable().default(null) })
  .strict();
export type Cancel = z.infer<typeof CancelSchema>;

const crewAndTime = {
  startsAt: z.string(),
  endsAt: z.string(),
  technicianId: z.string().uuid(),
  helperIds,
  // A delivery visit may also carry the installation work.
  includesInstallation: z.boolean().default(false),
};

/** The step is not asked for: a visit is always for the job's current step. */
export const BookSchema = z
  .object({
    ...crewAndTime,
    note: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type Book = z.infer<typeof BookSchema>;

export const MoveSchema = z.object(crewAndTime).strict();
export type Move = z.infer<typeof MoveSchema>;

export const LeaveSchema = z
  .object({
    technicianId: z.string().uuid(),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
  })
  .strict()
  .refine(
    (leave) => leave.endsOn >= leave.startsOn,
    'The end date is before the start date.',
  );
export type LeaveCreate = z.infer<typeof LeaveSchema>;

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
