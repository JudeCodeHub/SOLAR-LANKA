import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Decimal } from '../estimator/decimal.js';
import { quotationLineItems } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

type QuotationLineItemRow = typeof quotationLineItems.$inferSelect;
type QuotationRevisionRow = typeof schema.quotationRevisions.$inferSelect;
type QuotationRow = typeof schema.quotations.$inferSelect;

function money(value: string | null): string | null {
  return value === null ? null : new Decimal(value).toFixed(2);
}

function lineView(line: QuotationLineItemRow) {
  return {
    position: line.position,
    kind: line.kind,
    productId: line.productId,
    productSnapshot: line.productSnapshot,
    description: line.description,
    quantity: new Decimal(line.quantity).toFixed(3),
    unitPrice: money(line.unitPrice),
    lineTotal: money(line.lineTotal),
  };
}

/** Ported from the FastAPI backend's `app/api/quotation_views.py`. */
export async function revisionView(
  db: NodePgDatabase<typeof schema>,
  revision: QuotationRevisionRow,
) {
  const lines = await db
    .select()
    .from(quotationLineItems)
    .where(eq(quotationLineItems.revisionId, revision.id))
    .orderBy(asc(quotationLineItems.position));
  return {
    id: revision.id,
    quotationId: revision.quotationId,
    revisionNumber: revision.revisionNumber,
    status: revision.status,
    createdAt: revision.createdAt,
    sentAt: revision.sentAt,
    validUntil: revision.validUntil,
    capacityKwp:
      revision.capacityKwp === null
        ? null
        : new Decimal(revision.capacityKwp).toFixed(3),
    warrantyTerms: revision.warrantyTerms,
    exclusions: revision.exclusions,
    notes: revision.notes,
    advancePercent: money(revision.advancePercent),
    subtotal: money(revision.subtotal),
    discount: money(revision.discount),
    tax: money(revision.tax),
    total: money(revision.total),
    lines: lines.map(lineView),
  };
}

export async function currentQuotationView(
  db: NodePgDatabase<typeof schema>,
  quotation: QuotationRow,
  revision: QuotationRevisionRow,
) {
  const lines = await db
    .select()
    .from(quotationLineItems)
    .where(eq(quotationLineItems.revisionId, revision.id))
    .orderBy(asc(quotationLineItems.position));
  return {
    quotationId: quotation.id,
    revisionId: revision.id,
    revisionNumber: revision.revisionNumber,
    status: revision.status,
    terms: {
      lines: lines.map((line) => ({
        position: line.position,
        kind: line.kind,
        productId: line.productId,
        description: line.description,
        quantity: new Decimal(line.quantity).toFixed(3),
        unitPrice: new Decimal(line.unitPrice).toFixed(2),
        lineTotal: money(line.lineTotal),
      })),
      discountKind: revision.discountKind,
      discountValue: new Decimal(revision.discountValue).toFixed(2),
      taxRatePercent: new Decimal(revision.taxRatePercent).toFixed(2),
      capacityKwp:
        revision.capacityKwp === null
          ? null
          : new Decimal(revision.capacityKwp).toFixed(3),
      warrantyTerms: revision.warrantyTerms,
      exclusions: revision.exclusions,
      validityDays: revision.validityDays,
      notes: revision.notes,
      advancePercent: money(revision.advancePercent),
      subtotal: money(revision.subtotal),
      discount: money(revision.discount),
      tax: money(revision.tax),
      total: money(revision.total),
    },
  };
}
