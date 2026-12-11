import { desc, eq, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  quotationRevisions,
  quotations,
  requestDeliveries,
  quotationRequests,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  AcceptanceFailure,
  acceptanceFailure,
} from './quotation-acceptance.js';
import { QuotationState } from './quotation-states.js';

export class AcceptanceRejected extends Error {
  constructor(readonly failure: AcceptanceFailure) {
    super(failure);
  }
}

type Tx = NodePgDatabase<typeof schema>;
type QuotationRevisionRow = typeof quotationRevisions.$inferSelect;

/** Ported from the FastAPI backend's `app/services/quotation_acceptance.py`. Lock request -> delivery -> revision, validate, then update status only. */
export async function acceptRevisionInTransaction(
  tx: Tx,
  params: {
    customerId: string;
    requestId: string;
    quotationId: string;
    revisionId: string;
    now?: Date;
  },
): Promise<QuotationRevisionRow> {
  const [request] = await tx
    .select()
    .from(quotationRequests)
    .where(
      and(
        eq(quotationRequests.id, params.requestId),
        eq(quotationRequests.customerId, params.customerId),
      ),
    )
    .for('update');
  if (!request) throw new AcceptanceRejected(AcceptanceFailure.NOT_FOUND);

  const [target] = await tx
    .select({ deliveryId: requestDeliveries.id })
    .from(quotationRevisions)
    .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .where(
      and(
        eq(quotationRevisions.id, params.revisionId),
        eq(quotations.id, params.quotationId),
        eq(quotationRevisions.requestId, request.id),
        eq(requestDeliveries.requestId, request.id),
      ),
    );
  if (!target) throw new AcceptanceRejected(AcceptanceFailure.NOT_FOUND);

  const [delivery] = await tx
    .select()
    .from(requestDeliveries)
    .where(eq(requestDeliveries.id, target.deliveryId))
    .for('update');
  const [revision] = await tx
    .select()
    .from(quotationRevisions)
    .where(eq(quotationRevisions.id, params.revisionId))
    .for('update');

  const [currentSent] = await tx
    .select({ id: quotationRevisions.id })
    .from(quotationRevisions)
    .where(
      and(
        eq(quotationRevisions.quotationId, params.quotationId),
        eq(quotationRevisions.status, 'sent'),
      ),
    )
    .orderBy(desc(quotationRevisions.revisionNumber))
    .limit(1);

  const [winner] = await tx
    .select({ id: quotationRevisions.id })
    .from(quotationRevisions)
    .where(
      and(
        eq(quotationRevisions.requestId, request.id),
        eq(quotationRevisions.status, 'accepted'),
      ),
    )
    .limit(1);

  const failure = acceptanceFailure({
    requestOwned: true,
    revisionBelongsToRequest: true,
    requestStatus: request.status,
    deliveryStatus: delivery!.status,
    revisionStatus: revision!.status as QuotationState,
    revisionIsCurrentSent: currentSent?.id === revision!.id,
    sentAt: revision!.sentAt ? new Date(revision!.sentAt) : null,
    validUntil: revision!.validUntil ? new Date(revision!.validUntil) : null,
    now: params.now ?? new Date(),
    winnerExists: !!winner,
  });
  if (failure !== null) throw new AcceptanceRejected(failure);

  await tx
    .update(quotationRevisions)
    .set({ status: 'accepted' })
    .where(eq(quotationRevisions.id, revision!.id));
  return { ...revision!, status: 'accepted' };
}
