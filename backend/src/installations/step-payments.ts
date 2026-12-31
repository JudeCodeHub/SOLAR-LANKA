import { eq } from 'drizzle-orm';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import {
  installations,
  quotationPayments,
  quotationRevisions,
} from '../db/schema/index.js';
import type { Tx } from './installation-scope.js';

const cents = (value: string | number | null) =>
  Math.round(Number(value ?? 0) * 100);

/** Equipment leaves only after the advance; the system is handed over only when paid. */
export async function requirePayment(
  tx: Tx,
  installationId: string,
  stepKind: string,
): Promise<void> {
  if (stepKind !== 'equipment_delivery' && stepKind !== 'customer_handover') {
    return;
  }
  const [job] = await tx
    .select({
      revisionId: quotationRevisions.id,
      total: quotationRevisions.total,
      advancePercent: quotationRevisions.advancePercent,
    })
    .from(installations)
    .innerJoin(
      quotationRevisions,
      eq(installations.acceptedRevisionId, quotationRevisions.id),
    )
    .where(eq(installations.id, installationId));
  const payments = await tx
    .select({ amount: quotationPayments.amount })
    .from(quotationPayments)
    .where(eq(quotationPayments.revisionId, job!.revisionId));
  const paid = payments.reduce((sum, p) => sum + cents(p.amount), 0);
  const total = cents(job!.total);

  if (stepKind === 'customer_handover') {
    if (paid < total) {
      throw new BusinessConflict(
        'Full payment must be recorded before the handover.',
      );
    }
  } else if (
    paid < Math.round((total * Number(job!.advancePercent ?? 0)) / 100)
  ) {
    throw new BusinessConflict(
      'The advance payment must be recorded before equipment delivery.',
    );
  }
}
