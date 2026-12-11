import { Decimal } from '../estimator/decimal.js';

/** Ported from the FastAPI backend's `app/core/quotation_terms.py`. */
export const MONEY_UNIT = new Decimal('0.01');
export const MONEY_MAX = new Decimal('9999999999999999.99');
const MAX_VALIDITY_DAYS = 90;

export function roundLkr(amount: Decimal): Decimal {
  return amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function checkValidityWindow(sentAt: Date, validUntil: Date): void {
  const durationMs = validUntil.getTime() - sentAt.getTime();
  const maxMs = MAX_VALIDITY_DAYS * 24 * 60 * 60 * 1000;
  if (durationMs <= 0 || durationMs > maxMs) {
    throw new Error(
      'Quotation validity must be after sending and within 90 days.',
    );
  }
}

export function validAt(sentAt: Date, validUntil: Date, now: Date): boolean {
  checkValidityWindow(sentAt, validUntil);
  return (
    sentAt.getTime() <= now.getTime() && now.getTime() < validUntil.getTime()
  );
}

export interface QuotationTotals {
  lineTotals: readonly Decimal[];
  subtotal: Decimal;
  discount: Decimal;
  tax: Decimal;
  total: Decimal;
}

/** Calculate authoritative LKR amounts from validated quantity/price inputs. */
export function calculateTotals(
  lines: readonly { quantity: Decimal; unitPrice: Decimal }[],
  options: {
    discountKind: 'none' | 'fixed' | 'percent';
    discountValue: Decimal;
    taxRatePercent: Decimal;
  },
): QuotationTotals {
  if (
    lines.length === 0 ||
    options.discountValue.lt(0) ||
    options.taxRatePercent.lt(0) ||
    options.taxRatePercent.gt(100)
  ) {
    throw new Error('Invalid quotation amounts.');
  }
  const lineTotals: Decimal[] = [];
  for (const line of lines) {
    if (line.quantity.lte(0) || line.unitPrice.lt(0)) {
      throw new Error('Line quantity and price must be nonnegative.');
    }
    const lineTotal = roundLkr(line.quantity.mul(line.unitPrice));
    if (lineTotal.gt(MONEY_MAX)) {
      throw new Error('Quotation line exceeds the supported money range.');
    }
    lineTotals.push(lineTotal);
  }
  const subtotal = lineTotals.reduce(
    (sum, value) => sum.add(value),
    new Decimal(0),
  );
  if (subtotal.gt(MONEY_MAX)) {
    throw new Error('Quotation subtotal exceeds the supported money range.');
  }

  let discount: Decimal;
  if (options.discountKind === 'none') {
    if (!options.discountValue.eq(0)) {
      throw new Error('A no-discount quote must use zero discount.');
    }
    discount = new Decimal(0);
  } else if (options.discountKind === 'fixed') {
    discount = roundLkr(options.discountValue);
  } else {
    if (options.discountValue.gt(100)) {
      throw new Error('Percentage discount cannot exceed 100.');
    }
    discount = roundLkr(subtotal.mul(options.discountValue).div(100));
  }
  if (discount.gt(subtotal)) {
    throw new Error('Discount cannot exceed the subtotal.');
  }
  const taxable = subtotal.sub(discount);
  const tax = roundLkr(taxable.mul(options.taxRatePercent).div(100));
  const total = taxable.add(tax);
  if (total.gt(MONEY_MAX)) {
    throw new Error('Quotation total exceeds the supported money range.');
  }
  return { lineTotals, subtotal, discount, tax, total };
}
