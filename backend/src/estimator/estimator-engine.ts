import { Decimal } from './decimal.js';
import type { DecimalValue } from './decimal.js';
import { SUPPORTED_SCENARIOS } from './estimator-scenario.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';

export interface ValueRange<T> {
  minimum: T;
  maximum: T;
}

export interface SizingEstimate {
  panelCount: ValueRange<number>;
  roofPanelCapacity: number;
  capacityKwp: ValueRange<Decimal>;
  installedAreaM2: ValueRange<Decimal>;
  annualGenerationKwh: ValueRange<Decimal> | null;
  averageMonthlyGenerationKwh: ValueRange<Decimal> | null;
}

/** The configuration row shape the engine needs; the Drizzle row satisfies this. */
export interface EstimatorConfigRow {
  status: string;
  scenario: string;
  assumptions: unknown;
  sourceMetadata: unknown;
}

export function positiveDecimal(value: unknown, name: string): Decimal {
  let number: Decimal;
  try {
    number = new Decimal(value as DecimalValue);
  } catch {
    throw new Error(`Invalid ${name}`);
  }
  if (!number.isFinite() || number.lte(0)) throw new Error(`Invalid ${name}`);
  return number;
}

export function boundedFactor(value: unknown, name: string): Decimal {
  let number: Decimal;
  try {
    number = new Decimal(value as DecimalValue);
  } catch {
    throw new Error(`Invalid ${name}`);
  }
  if (!number.isFinite() || number.lt(0) || number.gt(1))
    throw new Error(`Invalid ${name}`);
  return number;
}

export function assumptionRange(
  raw: unknown,
  name: string,
  options: { factor?: boolean } = {},
): ValueRange<Decimal> {
  const keys =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? Object.keys(raw).sort()
      : null;
  if (!keys || keys.length !== 2 || keys[0] !== 'high' || keys[1] !== 'low') {
    throw new Error(`Invalid ${name}`);
  }
  const parser = options.factor ? boundedFactor : positiveDecimal;
  const record = raw as Record<string, unknown>;
  const low = parser(record.low, name);
  const high = parser(record.high, name);
  if (low.gt(high)) throw new Error(`Invalid ${name}`);
  return { minimum: low, maximum: high };
}

/** Apply the hand-checkable 7.04 formulas without inventing missing values. */
export function calculateSizing(
  inputs: EstimatorInputs,
  config: EstimatorConfigRow,
): SizingEstimate {
  const supported = SUPPORTED_SCENARIOS[inputs.connectionScheme];
  if (
    config.status !== 'published' ||
    config.scenario !== supported.identifier
  ) {
    throw new Error('A published configuration for this scenario is required');
  }
  const sourceMetadata = config.sourceMetadata;
  if (
    typeof sourceMetadata !== 'object' ||
    sourceMetadata === null ||
    !(sourceMetadata as Record<string, unknown>).yield
  ) {
    throw new Error('A sourced yield configuration is required');
  }
  const assumptions = config.assumptions;
  if (
    typeof assumptions !== 'object' ||
    assumptions === null ||
    Array.isArray(assumptions)
  ) {
    throw new Error('Invalid assumptions');
  }
  const a = assumptions as Record<string, unknown>;
  const panelWatts = positiveDecimal(a.panelWattageW, 'panel wattage');
  const panelArea = positiveDecimal(a.panelAreaM2, 'panel area');
  const yieldRange = assumptionRange(a.annualYieldKwhPerKwp, 'annual yield');
  const panelKwp = panelWatts.div(1000);
  const roofCount = new Decimal(inputs.usableRoofAreaM2)
    .div(panelArea)
    .floor()
    .toNumber();

  const targetCount = (yieldValue: Decimal): number => {
    const targetKwp = new Decimal(12)
      .mul(inputs.monthlyConsumptionKwh)
      .div(yieldValue);
    return targetKwp.div(panelKwp).ceil().toNumber();
  };

  const minimumCount = Math.min(roofCount, targetCount(yieldRange.maximum));
  const maximumCount = Math.min(roofCount, targetCount(yieldRange.minimum));
  const count: ValueRange<number> = {
    minimum: minimumCount,
    maximum: maximumCount,
  };
  const capacity: ValueRange<Decimal> = {
    minimum: panelKwp.mul(minimumCount),
    maximum: panelKwp.mul(maximumCount),
  };
  const area: ValueRange<Decimal> = {
    minimum: panelArea.mul(minimumCount),
    maximum: panelArea.mul(maximumCount),
  };

  let generation: ValueRange<Decimal> | null = null;
  let monthly: ValueRange<Decimal> | null = null;
  if (maximumCount === 0) {
    generation = { minimum: new Decimal(0), maximum: new Decimal(0) };
  } else if (inputs.shadingCondition !== null) {
    const factors = a.shadingFactors;
    if (typeof factors !== 'object' || factors === null) {
      throw new Error('Invalid shading factors');
    }
    const factor = assumptionRange(
      (factors as Record<string, unknown>)[inputs.shadingCondition],
      'shading factor',
      { factor: true },
    );
    generation = {
      minimum: capacity.minimum.mul(yieldRange.minimum).mul(factor.minimum),
      maximum: capacity.maximum.mul(yieldRange.maximum).mul(factor.maximum),
    };
  }
  if (generation !== null) {
    monthly = {
      minimum: generation.minimum.div(12),
      maximum: generation.maximum.div(12),
    };
  }
  return {
    panelCount: count,
    roofPanelCapacity: roofCount,
    capacityKwp: capacity,
    installedAreaM2: area,
    annualGenerationKwh: generation,
    averageMonthlyGenerationKwh: monthly,
  };
}
