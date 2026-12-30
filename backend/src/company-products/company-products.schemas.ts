import { z } from 'zod';

import { Decimal } from '../estimator/decimal.js';
import {
  PanelEditSchema,
  InverterEditSchema,
} from '../catalogue/catalogue-admin.schemas.js';

const Name = z.string().trim().min(1).max(255);
const Currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .nullable()
  .optional();
const Price = z.coerce
  .number()
  .gte(0)
  .nullable()
  .optional()
  .transform((value) =>
    value === null || value === undefined
      ? value
      : new Decimal(value).toFixed(2),
  );

/** Ported from the FastAPI backend's `app/api/schemas/company_products.py`. */
export const ProductCreateSchema = z
  .object({
    kind: z.enum(['panel', 'inverter']),
    brand: Name,
    model: Name,
    imageUrls: z.array(z.string()).nullable().optional(),
    datasheetUrls: z.array(z.string()).nullable().optional(),
    sourceUrl: z.string().trim().max(2000).nullable().optional(),
    indicativePrice: Price,
    currency: Currency,
    isDemoPrice: z.boolean().default(false),
    companyClaim: z.string().trim().max(2000).nullable().optional(),
    panel: PanelEditSchema.optional(),
    inverter: InverterEditSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (
      (body.indicativePrice === null || body.indicativePrice === undefined) !==
      (body.currency === null || body.currency === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Price and currency must be supplied together or both left out',
      });
    }
    if (body.kind === 'panel' && body.panel === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Panel specifications are required for a panel listing',
        path: ['panel'],
      });
    }
    if (body.kind === 'inverter' && body.inverter === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Inverter specifications are required for an inverter listing',
        path: ['inverter'],
      });
    }
    if (body.kind === 'panel' && body.inverter !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Inverter specifications do not apply to a panel listing',
        path: ['inverter'],
      });
    }
    if (body.kind === 'inverter' && body.panel !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Panel specifications do not apply to an inverter listing',
        path: ['panel'],
      });
    }
  });
export type ProductCreate = z.infer<typeof ProductCreateSchema>;

/** Ported from the FastAPI backend's `app/api/schemas/company_products.py`: specifications can also be corrected. */
export const ProductListingUpdateSchema = z
  .object({
    brand: Name.optional(),
    model: Name.optional(),
    imageUrls: z.array(z.string()).nullable().optional(),
    datasheetUrls: z.array(z.string()).nullable().optional(),
    sourceUrl: z.string().trim().max(2000).nullable().optional(),
    indicativePrice: Price,
    currency: Currency,
    isDemoPrice: z.boolean().optional(),
    companyClaim: z.string().trim().max(2000).nullable().optional(),
    panel: PanelEditSchema.optional(),
    inverter: InverterEditSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Supply at least one field to update',
      });
    }
    if (
      ('indicativePrice' in body || 'currency' in body) &&
      (body.indicativePrice === null || body.indicativePrice === undefined) !==
        (body.currency === null || body.currency === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Price and currency must be supplied together or both cleared',
      });
    }
  });
export type ProductListingUpdate = z.infer<typeof ProductListingUpdateSchema>;

export interface ProductListingView {
  id: string;
  kind: 'panel' | 'inverter';
  brand: string;
  model: string;
  isArchived: boolean;
  imageUrls: string[] | null;
  datasheetUrls: string[] | null;
  sourceUrl: string | null;
  indicativePrice: string | null;
  currency: string | null;
  isDemoPrice: boolean;
  companyClaim: string | null;
  createdAt: string;
}
