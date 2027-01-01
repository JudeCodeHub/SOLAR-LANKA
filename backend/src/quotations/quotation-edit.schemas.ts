import { z } from 'zod';

import { MAX_AMOUNT } from '../common/limits.js';
import { Decimal } from '../estimator/decimal.js';
import { roundLkr } from './quotation-terms.js';

const MoneyAmount = z.coerce
  .number()
  .finite()
  .transform((value) => new Decimal(value));

const DraftLineInputSchema = z
  .object({
    kind: z.enum(['equipment', 'charge']),
    productId: z.string().uuid().nullable().default(null),
    description: z.string().trim().min(1).max(500),
    quantity: z.coerce
      .number()
      .gt(0)
      .transform((value) => new Decimal(value)),
    unitPrice: MoneyAmount.refine(
      (value) => value.gte(0) && value.lte(MAX_AMOUNT),
    ),
  })
  .strict()
  .refine((line) => (line.kind === 'equipment') === (line.productId !== null), {
    message: 'Equipment requires a product; charges cannot reference one.',
    path: ['productId'],
  });

export const DraftTermsInputSchema = z
  .object({
    // A draft may be saved without items; issuing still requires one.
    lines: z.array(DraftLineInputSchema).max(50),
    discountKind: z.enum(['none', 'fixed', 'percent']).default('none'),
    discountValue: MoneyAmount.refine((value) => value.gte(0)).default(
      new Decimal(0),
    ),
    taxRatePercent: MoneyAmount.refine(
      (value) => value.gte(0) && value.lte(100),
    ).default(new Decimal(0)),
    capacityKwp: z.coerce
      .number()
      .gt(0)
      .nullable()
      .default(null)
      .transform((value) => (value === null ? null : new Decimal(value))),
    warrantyTerms: z.string().trim().min(1).max(2000).nullable().default(null),
    exclusions: z.string().trim().min(1).max(2000).nullable().default(null),
    validityDays: z.number().int().min(1).max(90).nullable().default(null),
    notes: z.string().trim().max(4000).nullable().default(null),
    // The share of the total asked for before the work starts.
    advancePercent: z.number().min(0).max(100).default(50),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.discountKind === 'none' && !body.discountValue.eq(0)) {
      ctx.addIssue({
        code: 'custom',
        message: 'A zero discount is required when discountKind is none.',
      });
    }
    if (body.discountKind === 'percent' && body.discountValue.gt(100)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Percentage discount cannot exceed 100.',
      });
    }
    if (body.discountKind === 'fixed') {
      const subtotal = body.lines.reduce(
        (sum, line) => sum.add(roundLkr(line.quantity.mul(line.unitPrice))),
        new Decimal(0),
      );
      if (body.discountValue.gt(subtotal)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Fixed discount cannot exceed the line subtotal.',
        });
      }
    }
  });
export type DraftTermsInput = z.infer<typeof DraftTermsInputSchema>;

export const DeliveryProgressUpdateSchema = z
  .object({ status: z.enum(['viewed', 'responding']) })
  .strict();
export type DeliveryProgressUpdate = z.infer<
  typeof DeliveryProgressUpdateSchema
>;

export const CompanyNoteCreateSchema = z
  .object({ body: z.string().trim().min(1).max(4000) })
  .strict();
export type CompanyNoteCreate = z.infer<typeof CompanyNoteCreateSchema>;
