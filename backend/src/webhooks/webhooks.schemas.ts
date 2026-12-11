import { z } from 'zod';

const UserDataSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(255)
    .regex(/^user_\S+$/),
  banned: z.boolean().nullable().optional(),
  locked: z.boolean().nullable().optional(),
});

export const LifecyclePayloadSchema = z.object({
  type: z.enum(['user.created', 'user.updated', 'user.deleted']),
  object: z.literal('event'),
  instance_id: z.string(),
  timestamp: z.number().int().gt(0).lte(Number.MAX_SAFE_INTEGER),
  data: UserDataSchema,
});
export type LifecyclePayload = z.infer<typeof LifecyclePayloadSchema>;
