import { z } from 'zod';

import { DISTRICTS } from '../companies/companies.schemas.js';
import {
  ConnectionScheme,
  requireSupportedScenario,
} from './estimator-scenario.js';

const EnergyKwh = z.coerce.number().min(0);
const AreaM2 = z.coerce.number().min(0);
const Percentage = z.coerce.number().min(0).max(100);
const MoneyAmount = z.coerce.number().min(0);

export const EstimatorInputsSchema = z
  .object({
    monthlyConsumptionKwh: EnergyKwh,
    district: z.enum(DISTRICTS),
    usableRoofAreaM2: AreaM2,
    shadingCondition: z
      .enum(['none', 'partial', 'heavy'])
      .nullable()
      .default(null),
    daytimeConsumptionPercent: Percentage.nullable().default(null),
    monthlyBillLkr: MoneyAmount.nullable().default(null),
    connectionScheme: z.nativeEnum(ConnectionScheme),
    systemType: z.enum(['on_grid', 'off_grid', 'hybrid']),
    backupRequired: z.boolean(),
  })
  .strict()
  .superRefine((body, ctx) => {
    try {
      requireSupportedScenario({
        scheme: body.connectionScheme,
        systemType: body.systemType,
        backupRequired: body.backupRequired,
      });
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: (error as Error).message });
    }
  });
export type EstimatorInputs = z.infer<typeof EstimatorInputsSchema>;
