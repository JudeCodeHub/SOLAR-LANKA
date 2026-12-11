import { z } from 'zod';

import { DISTRICTS } from '../companies/companies.schemas.js';

export const QuotationRequestCreateSchema = z
  .object({
    district: z.enum(DISTRICTS),
    details: z.string().trim().min(1).max(4000),
    monthlyConsumptionKwh: z.coerce.number().min(0).nullable().default(null),
    savedEstimateId: z.string().uuid().nullable().default(null),
    companyIds: z.array(z.string().uuid()).min(1).max(5),
  })
  .strict()
  .refine((body) => new Set(body.companyIds).size === body.companyIds.length, {
    message: 'Select each company only once',
    path: ['companyIds'],
  });
export type QuotationRequestCreate = z.infer<
  typeof QuotationRequestCreateSchema
>;
