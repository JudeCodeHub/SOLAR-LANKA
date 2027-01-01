import { z } from 'zod';

import { MAX_AMOUNT } from '../common/limits.js';
import { Decimal } from '../estimator/decimal.js';
import { MONEY_UNIT } from './quotation-terms.js';

export const PaymentCreateSchema = z
  .object({
    amount: z.coerce
      .number()
      .finite()
      .transform((value) => new Decimal(value))
      .refine((value) => value.gte(MONEY_UNIT), {
        message: 'Enter an amount greater than zero.',
      })
      .refine((value) => value.decimalPlaces() <= 2, {
        message: 'An amount has at most two decimal places.',
      }),
    // One day of allowance, since the company's date can be ahead of UTC.
    paidOn: z.iso
      .date()
      .refine((day) => Date.parse(day) <= Date.now() + 86_400_000, {
        message: 'The payment date cannot be in the future.',
      }),
    method: z.enum(['cash', 'bank_transfer', 'cheque']),
    reference: z.string().trim().max(100).nullable().default(null),
  })
  .strict();
export type PaymentCreate = z.infer<typeof PaymentCreateSchema>;

export const RepairChargeSchema = z
  .object({
    amount: z.number().min(1).max(MAX_AMOUNT).multipleOf(0.01).nullable(),
  })
  .strict();
export type RepairCharge = z.infer<typeof RepairChargeSchema>;
