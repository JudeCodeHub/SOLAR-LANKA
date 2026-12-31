import { and, eq, gte, inArray } from 'drizzle-orm';

import { technicianLeave } from '../db/schema/index.js';
import type { Tx } from '../installations/installation-scope.js';
import type { Leave } from './site-visit-attention.js';

/** Leave of these people that has not ended before the given date. */
export async function leaveFor(
  tx: Tx,
  technicianIds: (string | null)[],
  fromDay: string,
): Promise<Leave[]> {
  const ids = technicianIds.filter((id) => id !== null);
  if (!ids.length) return [];
  return tx
    .select({
      technicianId: technicianLeave.technicianId,
      startsOn: technicianLeave.startsOn,
      endsOn: technicianLeave.endsOn,
    })
    .from(technicianLeave)
    .where(
      and(
        inArray(technicianLeave.technicianId, ids),
        gte(technicianLeave.endsOn, fromDay),
      ),
    );
}

export async function companyLeave(tx: Tx, companyId: string, fromDay: string) {
  return tx
    .select({
      id: technicianLeave.id,
      technicianId: technicianLeave.technicianId,
      startsOn: technicianLeave.startsOn,
      endsOn: technicianLeave.endsOn,
    })
    .from(technicianLeave)
    .where(
      and(
        eq(technicianLeave.companyId, companyId),
        gte(technicianLeave.endsOn, fromDay),
      ),
    )
    .orderBy(technicianLeave.startsOn);
}
