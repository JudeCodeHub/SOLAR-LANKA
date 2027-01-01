import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { siteVisitEvents, siteVisits } from '../db/schema/index.js';
import type { Tx } from '../installations/installation-scope.js';
import { announceVisit } from '../messages/auto-messages.js';
import { localDay } from './site-visit-attention.js';
import { publishEvent } from '../workflows/publish.js';
import { servesStep } from './visit-steps.js';

export async function recordVisit(
  tx: Tx,
  visit: { id: string; status: string },
  actorId: string,
  action: string,
  before: string | null,
  reason: string | null = null,
): Promise<void> {
  await tx.insert(siteVisitEvents).values({
    id: randomUUID(),
    visitId: visit.id,
    actorId,
    action,
    fromStatus: before,
    toStatus: visit.status,
    reason,
  });
}

export async function cancelledEvent(
  tx: Tx,
  visitId: string,
  actorId: string,
): Promise<void> {
  await publishEvent(tx, {
    id: randomUUID(),
    eventKey: `site_visit.cancelled:${visitId}`,
    eventType: 'site_visit.cancelled',
    aggregateKind: 'site_visit',
    aggregateId: visitId,
    payload: { version: 1, visitId, actorId },
  });
}

/**
 * A completed step closes its visits: those up to today are done, and those
 * booked for later are no longer needed. A delivery visit that also carries the
 * installation stays booked until the installation is completed.
 */
export async function closeStepVisits(
  tx: Tx,
  installationId: string,
  stepKind: string,
  actorId: string,
): Promise<void> {
  const booked = await tx
    .select()
    .from(siteVisits)
    .where(
      and(
        eq(siteVisits.installationId, installationId),
        eq(siteVisits.status, 'confirmed'),
      ),
    )
    .for('update');
  const now = Date.now();
  for (const visit of booked) {
    if (!servesStep(visit, stepKind)) continue;
    if (stepKind === 'equipment_delivery' && visit.includesInstallation) {
      continue;
    }
    const done =
      localDay(visit.confirmedStartsAt!, visit.timezone) <=
      localDay(now, visit.timezone);
    const status = done ? 'completed' : 'cancelled';
    await tx
      .update(siteVisits)
      .set(
        done
          ? {
              status,
              completedAt: new Date().toISOString(),
              completedBy: actorId,
              completionSummary: 'Photographs approved.',
              outcome: 'completed',
            }
          : { status },
      )
      .where(eq(siteVisits.id, visit.id));
    await recordVisit(
      tx,
      { id: visit.id, status },
      actorId,
      status,
      visit.status,
    );
    if (!done) {
      await cancelledEvent(tx, visit.id, actorId);
      await announceVisit(tx, visit.id, 'cancelled');
    }
  }
}

/** Cancel everything still booked on a job that is being cancelled. */
export async function cancelJobVisits(
  tx: Tx,
  installationId: string,
  actorId: string,
): Promise<void> {
  const booked = await tx
    .select()
    .from(siteVisits)
    .where(
      and(
        eq(siteVisits.installationId, installationId),
        eq(siteVisits.status, 'confirmed'),
      ),
    )
    .for('update');
  for (const visit of booked) {
    await tx
      .update(siteVisits)
      .set({ status: 'cancelled' })
      .where(eq(siteVisits.id, visit.id));
    await recordVisit(
      tx,
      { id: visit.id, status: 'cancelled' },
      actorId,
      'cancelled',
      visit.status,
    );
    await cancelledEvent(tx, visit.id, actorId);
    // A visit already past needs no notice.
    if (Date.parse(visit.confirmedStartsAt!) > Date.now()) {
      await announceVisit(tx, visit.id, 'cancelled');
    }
  }
}
