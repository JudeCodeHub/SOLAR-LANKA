import { z } from 'zod';

const Title = z.string().trim().min(1).max(255);

export const PromotionCreateSchema = z
  .object({
    title: Title,
    description: z.string().trim().max(2000).nullable().optional(),
    imageUrl: z.string().trim().max(2000).nullable().optional(),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.startsAt && body.endsAt && body.endsAt <= body.startsAt) {
      ctx.addIssue({
        code: 'custom',
        message: 'endsAt must be after startsAt',
        path: ['endsAt'],
      });
    }
  });
export type PromotionCreate = z.infer<typeof PromotionCreateSchema>;

export const PromotionUpdateSchema = z
  .object({
    title: Title.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    imageUrl: z.string().trim().max(2000).nullable().optional(),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Supply at least one field to update',
      });
    }
    if (body.startsAt && body.endsAt && body.endsAt <= body.startsAt) {
      ctx.addIssue({
        code: 'custom',
        message: 'endsAt must be after startsAt',
        path: ['endsAt'],
      });
    }
  });
export type PromotionUpdate = z.infer<typeof PromotionUpdateSchema>;

export interface PromotionView {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isArchived: boolean;
  createdAt: string;
}
