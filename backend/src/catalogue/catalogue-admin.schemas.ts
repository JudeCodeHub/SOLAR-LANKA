import { z } from 'zod';

import { WebAddress } from '../common/limits.js';
import { Decimal } from '../estimator/decimal.js';

const Name = z.string().trim().min(1).max(255);

/** A `numeric` column stores/returns a string; a null clears the field. */
function decimalString(
  scale: number,
  options: { gt?: number; gte?: number } = {},
) {
  let schema = z.coerce.number();
  if (options.gt !== undefined) schema = schema.gt(options.gt);
  if (options.gte !== undefined) schema = schema.gte(options.gte);
  return schema
    .nullable()
    .optional()
    .transform((value) =>
      value === null || value === undefined
        ? value
        : new Decimal(value).toFixed(scale),
    );
}

/** At least one known field must have been sent, explicit `null` included. Ported from `app/api/schemas/catalogue_admin.py`. */
export const ProductEditSchema = z
  .object({
    brand: Name.nullable().optional(),
    model: Name.nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    const keys = Object.keys(body);
    if (
      keys.length === 0 ||
      keys.some((key) => body[key as keyof typeof body] === null)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Supply a non-null field to edit',
      });
    }
  })
  // A `null` value fails validation above; this only narrows the type for callers.
  .transform((body) => body as { brand?: string; model?: string });
export type ProductEdit = z.infer<typeof ProductEditSchema>;

/** Ported from `app/api/schemas/catalogue_admin.py`: a null clears the field; at least one field is required. */
export const PanelEditSchema = z
  .object({
    wattageW: decimalString(3, { gt: 0 }),
    efficiencyPercent: z.coerce
      .number()
      .gt(0)
      .lte(100)
      .nullable()
      .optional()
      .transform((value) =>
        value === null || value === undefined
          ? value
          : new Decimal(value).toFixed(3),
      ),
    cellType: Name.max(100).nullable().optional(),
    voltageAtMaxPowerV: decimalString(3, { gt: 0 }),
    openCircuitVoltageV: decimalString(3, { gt: 0 }),
    currentAtMaxPowerA: decimalString(3, { gt: 0 }),
    shortCircuitCurrentA: decimalString(3, { gt: 0 }),
    productWarrantyYears: decimalString(2, { gte: 0 }),
    performanceWarrantyYears: decimalString(2, { gte: 0 }),
    warrantyDetails: z.string().trim().max(2000).nullable().optional(),
    countryOfManufacture: Name.max(100).nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Supply a specification to edit',
      });
    }
  });
export type PanelEdit = z.infer<typeof PanelEditSchema>;

export const InverterEditSchema = z
  .object({
    category: z.enum(['on_grid', 'off_grid', 'hybrid']).nullable().optional(),
    capacityKw: decimalString(3, { gt: 0 }),
    mpptCount: z.coerce.number().int().gte(0).nullable().optional(),
    warrantyYears: decimalString(2, { gte: 0 }),
    warrantyDetails: z.string().trim().max(2000).nullable().optional(),
    compatibilityNotes: z.string().trim().max(4000).nullable().optional(),
    compatibilitySourceUrl: WebAddress.pipe(z.string().max(2000))
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Supply a specification to edit',
      });
    }
  });
export type InverterEdit = z.infer<typeof InverterEditSchema>;
