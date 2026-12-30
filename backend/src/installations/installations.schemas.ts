import { z } from 'zod';

import { MilestoneStatus } from './installation-milestones.js';

const MilestoneEvidenceSchema = z.object({
  kind: z.string(),
  assetId: z.string().uuid(),
});

const isoDateWithTimezone = (value: string) => !Number.isNaN(Date.parse(value));

export const MilestoneTransitionSchema = z
  .object({
    status: z.nativeEnum(MilestoneStatus),
    evidence: z.array(MilestoneEvidenceSchema).max(8).default([]),
    reason: z.string().max(1000).nullable().default(null),
    delayUntil: z
      .string()
      .refine(isoDateWithTimezone, 'Delay must include a timezone')
      .nullable()
      .default(null),
    nextAction: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type MilestoneTransition = z.infer<typeof MilestoneTransitionSchema>;

export const MilestoneScheduleUpdateSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000),
    delayUntil: z
      .string()
      .refine(isoDateWithTimezone, 'Delay must include a timezone')
      .nullable()
      .default(null),
    nextAction: z.string().max(1000).nullable().default(null),
  })
  .strict();
export type MilestoneScheduleUpdate = z.infer<
  typeof MilestoneScheduleUpdateSchema
>;

export const InternalNoteCreateSchema = z
  .object({ body: z.string().trim().min(1).max(2000) })
  .strict();
export type InternalNoteCreate = z.infer<typeof InternalNoteCreateSchema>;

export const SubmissionCreateSchema = z
  .object({ note: z.string().trim().max(500).optional() })
  .strict();
export type SubmissionCreate = z.infer<typeof SubmissionCreateSchema>;

export const SubmissionReturnSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();
export type SubmissionReturn = z.infer<typeof SubmissionReturnSchema>;
