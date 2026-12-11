import { Decimal } from './decimal.js';
import type { DecimalValue } from './decimal.js';
import {
  assumptionRange,
  calculateSizing,
  positiveDecimal,
} from './estimator-engine.js';
import type {
  EstimatorConfigRow,
  SizingEstimate,
  ValueRange,
} from './estimator-engine.js';
import { ConnectionScheme } from './estimator-scenario.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';

export interface FinancialEstimate {
  installedCostLkr: ValueRange<Decimal> | null;
  baselineMonthlyBillLkr: Decimal | null;
  monthlySavingsLkr: ValueRange<Decimal> | null;
  annualSavingsLkr: ValueRange<Decimal> | null;
  simplePaybackYears: ValueRange<Decimal> | null;
}

const MISSING: FinancialEstimate = {
  installedCostLkr: null,
  baselineMonthlyBillLkr: null,
  monthlySavingsLkr: null,
  annualSavingsLkr: null,
  simplePaybackYears: null,
};

export function nonnegative(value: unknown, name: string): Decimal {
  let amount: Decimal;
  try {
    amount = new Decimal(value as DecimalValue);
  } catch {
    throw new Error(`Invalid ${name}`);
  }
  if (!amount.isFinite() || amount.lt(0)) throw new Error(`Invalid ${name}`);
  return amount;
}

export function installedCost(
  sizing: SizingEstimate,
  config: EstimatorConfigRow,
): ValueRange<Decimal> | null {
  const sourceMetadata = config.sourceMetadata as Record<
    string,
    unknown
  > | null;
  const source =
    typeof sourceMetadata === 'object' && sourceMetadata !== null
      ? (sourceMetadata.cost as Record<string, unknown> | undefined)
      : undefined;
  const assumptions = config.assumptions as Record<string, unknown> | null;
  if (
    typeof source !== 'object' ||
    source === null ||
    source.basis !== 'installer_quote' ||
    !source.effectiveFrom ||
    !source.url ||
    typeof assumptions !== 'object' ||
    assumptions === null ||
    assumptions.installedCostLkrPerKwp == null ||
    assumptions.fixedInstallationCostLkr == null
  ) {
    return null;
  }
  const rate = assumptionRange(
    assumptions.installedCostLkrPerKwp,
    'installed cost',
  );
  const fixedRaw = assumptions.fixedInstallationCostLkr;
  const fixedKeys =
    typeof fixedRaw === 'object' &&
    fixedRaw !== null &&
    !Array.isArray(fixedRaw)
      ? Object.keys(fixedRaw).sort()
      : null;
  if (
    !fixedKeys ||
    fixedKeys.length !== 2 ||
    fixedKeys[0] !== 'high' ||
    fixedKeys[1] !== 'low'
  ) {
    throw new Error('Invalid fixed installation cost');
  }
  const fixedRecord = fixedRaw as Record<string, unknown>;
  const fixed: ValueRange<Decimal> = {
    minimum: nonnegative(fixedRecord.low, 'fixed installation cost'),
    maximum: nonnegative(fixedRecord.high, 'fixed installation cost'),
  };
  if (fixed.minimum.gt(fixed.maximum))
    throw new Error('Invalid fixed installation cost');
  if (sizing.panelCount.maximum === 0) {
    return { minimum: new Decimal(0), maximum: new Decimal(0) };
  }
  return {
    minimum: sizing.capacityKwp.minimum.mul(rate.minimum).add(fixed.minimum),
    maximum: sizing.capacityKwp.maximum.mul(rate.maximum).add(fixed.maximum),
  };
}

interface TariffRegime {
  fromKwh: unknown;
  throughKwh?: unknown;
  blocks: unknown;
  fixedChargeLkr: unknown;
}

/** Bill a 30-day period using an explicit domestic regime and its blocks. */
export function monthlyBill(
  consumptionKwh: Decimal,
  tariff: Record<string, unknown>,
): Decimal {
  const regimes = tariff.regimes;
  if (!Array.isArray(regimes) || regimes.length === 0)
    throw new Error('Invalid tariff regimes');
  let selected: TariffRegime | null = null;
  for (const regime of regimes as unknown[]) {
    if (typeof regime !== 'object' || regime === null)
      throw new Error('Invalid tariff regime');
    const r = regime as Record<string, unknown>;
    const start = nonnegative(r.fromKwh, 'tariff threshold');
    const endRaw = r.throughKwh;
    const end =
      endRaw == null ? null : positiveDecimal(endRaw, 'tariff threshold');
    if (end !== null && end.lt(start))
      throw new Error('Invalid tariff threshold');
    const aboveStart = start.eq(0)
      ? consumptionKwh.gte(start)
      : consumptionKwh.gt(start);
    if (aboveStart && (end === null || consumptionKwh.lte(end))) {
      if (selected !== null) throw new Error('Overlapping tariff regimes');
      selected = r as unknown as TariffRegime;
    }
  }
  if (selected === null) throw new Error('Tariff does not cover consumption');
  const blocks = selected.blocks;
  if (!Array.isArray(blocks) || blocks.length === 0)
    throw new Error('Invalid tariff blocks');
  let energy = new Decimal(0);
  let previous = new Decimal(0);
  let covered = false;
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (typeof block !== 'object' || block === null)
      throw new Error('Invalid tariff block');
    const b = block as Record<string, unknown>;
    const limitRaw = b.throughKwh;
    const limit =
      limitRaw == null ? null : positiveDecimal(limitRaw, 'tariff block');
    if (limit === null && index !== blocks.length - 1) {
      throw new Error('Invalid tariff block order');
    }
    if (limit !== null && limit.lte(previous))
      throw new Error('Invalid tariff block order');
    const rate = nonnegative(b.rateLkrPerKwh, 'tariff rate');
    const upper =
      limit === null ? consumptionKwh : Decimal.min(consumptionKwh, limit);
    energy = energy.add(Decimal.max(upper.sub(previous), 0).mul(rate));
    if (limit === null || consumptionKwh.lte(limit)) {
      covered = true;
      break;
    }
    previous = limit;
  }
  if (!covered) throw new Error('Tariff blocks do not cover consumption');
  const fixed = nonnegative(selected.fixedChargeLkr, 'fixed charge');
  const other = nonnegative(tariff.otherMonthlyChargeLkr, 'other charge');
  const taxPercent = nonnegative(tariff.taxPercent, 'tax percent');
  if (taxPercent.gt(100)) throw new Error('Invalid tax percent');
  return energy
    .add(fixed)
    .add(other)
    .mul(new Decimal(1).add(taxPercent.div(100)));
}

export function exportRate(
  config: EstimatorConfigRow,
): ValueRange<Decimal> | null {
  const sourceMetadata = config.sourceMetadata as Record<string, unknown>;
  const assumptions = config.assumptions as Record<string, unknown>;
  const source = sourceMetadata.export as Record<string, unknown> | undefined;
  const raw = assumptions.exportRateLkrPerKwh;
  if (
    typeof source !== 'object' ||
    source === null ||
    !source.url ||
    !source.effectiveFrom ||
    raw == null
  ) {
    return null;
  }
  return assumptionRange(raw, 'export rate');
}

function withPayback(
  cost: ValueRange<Decimal> | null,
  baseline: Decimal | null,
  monthly: ValueRange<Decimal>,
): FinancialEstimate {
  const annual: ValueRange<Decimal> = {
    minimum: monthly.minimum.mul(12),
    maximum: monthly.maximum.mul(12),
  };
  let payback: ValueRange<Decimal> | null = null;
  if (cost !== null && annual.minimum.gt(0)) {
    payback = {
      minimum: cost.minimum.div(annual.maximum),
      maximum: cost.maximum.div(annual.minimum),
    };
  }
  return {
    installedCostLkr: cost,
    baselineMonthlyBillLkr: baseline,
    monthlySavingsLkr: monthly,
    annualSavingsLkr: annual,
    simplePaybackYears: payback,
  };
}

/** Return partial results only where published inputs support them. */
export function calculateFinancial(
  inputs: EstimatorInputs,
  config: EstimatorConfigRow,
): FinancialEstimate {
  const sizing = calculateSizing(inputs, config);
  const cost = installedCost(sizing, config);
  const missing: FinancialEstimate = { ...MISSING, installedCostLkr: cost };
  const scheme = inputs.connectionScheme;
  const generation = sizing.averageMonthlyGenerationKwh;
  const sourceMetadata = config.sourceMetadata as Record<string, unknown>;
  const assumptions = config.assumptions as Record<string, unknown>;

  if (scheme !== ConnectionScheme.NET_METERING) {
    const rate = exportRate(config);
    if (rate === null || generation === null) return missing;
    const tariff = assumptions.domesticTariff as
      Record<string, unknown> | undefined;
    const tariffSource = sourceMetadata.tariff as
      Record<string, unknown> | undefined;
    const baseline =
      typeof tariff === 'object' &&
      tariff !== null &&
      typeof tariffSource === 'object' &&
      tariffSource !== null &&
      tariffSource.url &&
      tariffSource.effectiveFrom
        ? monthlyBill(new Decimal(inputs.monthlyConsumptionKwh), tariff)
        : null;

    if (scheme === ConnectionScheme.NET_PLUS) {
      // Every generated kWh is sold and the household bill is unchanged.
      const monthly: ValueRange<Decimal> = {
        minimum: generation.minimum.mul(rate.minimum),
        maximum: generation.maximum.mul(rate.maximum),
      };
      return withPayback(cost, baseline, monthly);
    }
    // Net accounting: daytime use offsets imports and the rest is paid at the feed-in rate.
    if (baseline === null || inputs.daytimeConsumptionPercent === null)
      return missing;
    const consumption = new Decimal(inputs.monthlyConsumptionKwh);
    const daytime = consumption.mul(inputs.daytimeConsumptionPercent).div(100);

    const monthlyValue = (generated: Decimal, rateValue: Decimal): Decimal => {
      const used = Decimal.min(generated, daytime);
      const bill = monthlyBill(consumption.sub(used), tariff!);
      return baseline.sub(bill).add(generated.sub(used).mul(rateValue));
    };

    const monthly: ValueRange<Decimal> = {
      minimum: monthlyValue(generation.minimum, rate.minimum),
      maximum: monthlyValue(generation.maximum, rate.maximum),
    };
    return withPayback(cost, baseline, monthly);
  }

  const source = sourceMetadata.tariff as Record<string, unknown> | undefined;
  const tariff = assumptions.domesticTariff as
    Record<string, unknown> | undefined;
  if (
    typeof source !== 'object' ||
    source === null ||
    !source.url ||
    !source.effectiveFrom ||
    typeof tariff !== 'object' ||
    tariff === null ||
    inputs.daytimeConsumptionPercent === null ||
    sizing.averageMonthlyGenerationKwh === null
  ) {
    return missing;
  }
  const consumption = new Decimal(inputs.monthlyConsumptionKwh);
  const baseline = monthlyBill(consumption, tariff);
  const generation2 = sizing.averageMonthlyGenerationKwh;
  // Self-use + exported credits offset imports for net metering.
  const lowBill = monthlyBill(
    Decimal.max(consumption.sub(generation2.maximum), 0),
    tariff,
  );
  const highBill = monthlyBill(
    Decimal.max(consumption.sub(generation2.minimum), 0),
    tariff,
  );
  const monthly: ValueRange<Decimal> = {
    minimum: baseline.sub(highBill),
    maximum: baseline.sub(lowBill),
  };
  const annual: ValueRange<Decimal> = {
    minimum: monthly.minimum.mul(12),
    maximum: monthly.maximum.mul(12),
  };
  let payback: ValueRange<Decimal> | null = null;
  if (cost !== null && annual.minimum.gt(0)) {
    payback = {
      minimum: cost.minimum.div(annual.maximum),
      maximum: cost.maximum.div(annual.minimum),
    };
  }
  return {
    installedCostLkr: cost,
    baselineMonthlyBillLkr: baseline,
    monthlySavingsLkr: monthly,
    annualSavingsLkr: annual,
    simplePaybackYears: payback,
  };
}
