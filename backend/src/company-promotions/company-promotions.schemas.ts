import { z } from 'zod';

const Title = z.string().trim().min(1).max(255);
const Picture = z.string().trim().url().max(2000);
const EndDate = z.coerce.date().refine((date) => date.getTime() > Date.now(), {
  message: 'The end date must be today or later.',
});

export const PromotionCreateSchema = z
  .object({
    title: Title,
    description: z.string().trim().max(2000).nullable().optional(),
    imageUrl: Picture,
    /** Left empty, the offer starts immediately. */
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: EndDate,
  })
  .strict();
export type PromotionCreate = z.infer<typeof PromotionCreateSchema>;

export const PromotionUpdateSchema = z
  .object({
    title: Title.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    imageUrl: Picture.optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: EndDate.optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Supply at least one field to update',
  });
export type PromotionUpdate = z.infer<typeof PromotionUpdateSchema>;

export type PromotionStatus = 'live' | 'scheduled' | 'ended' | 'archived';

export interface PromotionView {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isArchived: boolean;
  createdAt: string;
  status: PromotionStatus;
}
