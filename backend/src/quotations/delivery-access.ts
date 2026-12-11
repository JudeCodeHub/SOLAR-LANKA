import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { quotationRequests, requestDeliveries } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

export type Tx = NodePgDatabase<typeof schema>;
export type RequestDelivery = typeof requestDeliveries.$inferSelect;
export type QuotationRequestRow = typeof quotationRequests.$inferSelect;

/** Shared between company-inbox and company-quotations, as in the FastAPI original. */
export async function scopedDelivery(
  tx: Tx,
  deliveryId: string,
  companyId: string,
  lock = false,
): Promise<RequestDelivery> {
  const query = tx
    .select()
    .from(requestDeliveries)
    .where(
      and(
        eq(requestDeliveries.id, deliveryId),
        eq(requestDeliveries.companyId, companyId),
      ),
    );
  const [delivery] = lock ? await query.for('update') : await query;
  if (!delivery) throw new NotFoundException();
  return delivery;
}

export async function lockedActiveDelivery(
  tx: Tx,
  deliveryId: string,
  companyId: string,
): Promise<{ delivery: RequestDelivery; request: QuotationRequestRow }> {
  const candidate = await scopedDelivery(tx, deliveryId, companyId);
  const [request] = await tx
    .select()
    .from(quotationRequests)
    .where(eq(quotationRequests.id, candidate.requestId))
    .for('update');
  const delivery = await scopedDelivery(tx, deliveryId, companyId, true);
  if (
    request!.status !== 'submitted' ||
    delivery.status === 'closed' ||
    delivery.status === 'cancelled'
  ) {
    throw new ConflictException('This delivery is no longer active.');
  }
  return { delivery, request: request! };
}
