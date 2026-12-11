import { Decimal as DecimalJs } from 'decimal.js';

/** Precision far beyond anything these calculations need; avoids any silent truncation. */
export const Decimal = DecimalJs.clone({ precision: 40 });
export type Decimal = InstanceType<typeof Decimal>;
export type DecimalValue = string | number | bigint | Decimal;
