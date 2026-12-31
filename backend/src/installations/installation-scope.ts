import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  installations,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

export type Tx = NodePgDatabase<typeof schema>;
export type Installation = typeof installations.$inferSelect;

/** Shared by every route family that scopes an installation to its customer or company. */
export function scopeQuery(
  tx: Tx,
  params: { customerId?: string; companyId?: string },
) {
  const conditions = [];
  if (params.customerId !== undefined)
    conditions.push(eq(quotationRequests.customerId, params.customerId));
  if (params.companyId !== undefined)
    conditions.push(eq(requestDeliveries.companyId, params.companyId));
  return tx
    .select({ id: installations.id })
    .from(installations)
    .innerJoin(
      quotationRevisions,
      eq(installations.acceptedRevisionId, quotationRevisions.id),
    )
    .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .innerJoin(
      quotationRequests,
      eq(requestDeliveries.requestId, quotationRequests.id),
    )
    .where(and(...conditions));
}

export async function installationForScope(
  tx: Tx,
  installationId: string,
  params: { customerId?: string; companyId?: string; lock?: boolean },
): Promise<Installation> {
  const conditions = [eq(installations.id, installationId)];
  if (params.customerId !== undefined)
    conditions.push(eq(quotationRequests.customerId, params.customerId));
  if (params.companyId !== undefined)
    conditions.push(eq(requestDeliveries.companyId, params.companyId));
  const query = tx
    .select({ installation: installations })
    .from(installations)
    .innerJoin(
      quotationRevisions,
      eq(installations.acceptedRevisionId, quotationRevisions.id),
    )
    .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .innerJoin(
      quotationRequests,
      eq(requestDeliveries.requestId, quotationRequests.id),
    )
    .where(and(...conditions));
  const [row] = params.lock
    ? await query.for('update', { of: installations })
    : await query;
  if (!row) throw new NotFoundException();
  return row.installation;
}

/** Nothing further is done on a cancelled job. */
export function requireActive(job: { cancelledAt: string | null }): void {
  if (job.cancelledAt) {
    throw new BusinessConflict('This job has been cancelled.');
  }
}
