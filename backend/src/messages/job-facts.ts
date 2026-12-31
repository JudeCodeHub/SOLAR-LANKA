import { and, eq, inArray } from 'drizzle-orm';

import {
  appUsers,
  installations,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  user,
} from '../db/schema/index.js';
import type { Tx } from '../installations/installation-scope.js';

/** Whose job each installation is, and which company does it. */
export async function jobFacts(
  tx: Tx,
  filter: {
    installationId?: string;
    companyId?: string;
    customerId?: string;
    installationIds?: string[];
  },
) {
  const rows = await tx
    .select({
      installationId: installations.id,
      cancelledAt: installations.cancelledAt,
      companyId: requestDeliveries.companyId,
      customerId: quotationRequests.customerId,
      customerName: user.name,
      customerImage: user.image,
      requirements: quotationRequests.requirements,
    })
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
    .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
    .leftJoin(user, eq(user.id, appUsers.clerkSubject))
    .where(
      and(
        filter.installationId
          ? eq(installations.id, filter.installationId)
          : undefined,
        filter.installationIds
          ? inArray(installations.id, filter.installationIds)
          : undefined,
        filter.companyId
          ? eq(requestDeliveries.companyId, filter.companyId)
          : undefined,
        filter.customerId
          ? eq(quotationRequests.customerId, filter.customerId)
          : undefined,
      ),
    );
  return rows.map(({ requirements, ...row }) => ({
    ...row,
    customerName: row.customerName ?? 'Customer',
    district: (requirements as { district?: string }).district ?? null,
  }));
}
