import { randomUUID } from 'node:crypto';

import { and, eq, gt, lte, notExists } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  appUsers,
  companies,
  installationMilestoneEvents,
  installationMilestones,
  installations,
  notifications,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisitHelpers,
  siteVisits,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { preferencesFor } from '../notifications/notification-preferences.js';
import type { Mailer } from '../mail/email-delivery.js';
import { emailOnce } from '../mail/email-delivery.js';

type Tx = NodePgDatabase<typeof schema>;

const QUOTATION_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const VISIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const QUIET_FROM_HOUR = 21;
const QUIET_UNTIL_HOUR = 7;
const URGENT_WITHIN_MS = 3 * 60 * 60 * 1000;
// A fictional sample interval; real maintenance advice depends on the equipment and its warranty.
const MAINTENANCE_INTERVAL_MS = 365 * 24 * 60 * 60 * 1000;

/** Insert once per key; a repeated run or a retry finds the row and adds nothing. */
async function send(
  tx: Tx,
  mailer: Mailer | undefined,
  recipientId: string,
  key: string,
  kind: string,
  title: string,
  body: string,
  target: { targetKind: string; targetId: string },
): Promise<number> {
  const [active] = await tx
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.id, recipientId),
        eq(appUsers.isSuspended, false),
        eq(appUsers.providerState, 'active'),
      ),
    );
  if (!active) return 0;
  const preferences = await preferencesFor(tx, recipientId);
  if (!preferences.remindersEnabled) return 0;

  const inserted = await tx
    .insert(notifications)
    .values({
      id: randomUUID(),
      recipientId,
      dedupeKey: key,
      kind,
      title,
      body,
      targetKind: target.targetKind,
      targetId: target.targetId,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  if (mailer) {
    await emailOnce(tx, mailer, {
      recipientId,
      dedupeKey: key,
      kind,
      subject: title,
      body,
    });
  }
  return inserted.length;
}

/** Tell customers an offer still awaiting their answer is about to lapse. */
export async function remindPendingQuotations(
  tx: Tx,
  now: Date,
  mailer?: Mailer,
): Promise<number> {
  // Correlated to the outer request, via `quotationRequests` which only this query joins.
  const accepted = tx
    .select({ id: quotationRevisions.id })
    .from(quotationRevisions)
    .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .where(
      and(
        eq(requestDeliveries.requestId, quotationRequests.id),
        eq(quotationRevisions.status, 'accepted'),
      ),
    );

  const rows = await tx
    .select({
      revisionId: quotationRevisions.id,
      requestId: quotationRequests.id,
      customerId: quotationRequests.customerId,
    })
    .from(quotationRevisions)
    .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .innerJoin(
      quotationRequests,
      eq(requestDeliveries.requestId, quotationRequests.id),
    )
    .where(
      and(
        eq(quotationRevisions.status, 'sent'),
        gt(quotationRevisions.validUntil, now.toISOString()),
        lte(
          quotationRevisions.validUntil,
          new Date(now.getTime() + QUOTATION_WINDOW_MS).toISOString(),
        ),
        notExists(accepted),
      ),
    );

  let sent = 0;
  for (const row of rows) {
    sent += await send(
      tx,
      mailer,
      row.customerId,
      `reminder:quotation:${row.revisionId}`,
      'reminder.quotation_expiring',
      'An offer is about to expire',
      'You have an offer that is still waiting for your answer and ends soon.',
      { targetKind: 'request', targetId: row.requestId },
    );
  }
  return sent;
}

/** An IANA zone, or UTC when the stored name is no longer recognised. */
export function visitZone(name: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return name;
  } catch {
    return 'UTC';
  }
}

function localHour(date: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    hour: '2-digit',
  }).formatToParts(date);
  return Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
}

export function inQuietHours(now: Date, zone: string): boolean {
  const hour = localHour(now, zone);
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}

function localStamp(date: Date, zone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day} ${parts.month} ${parts.year} at ${parts.hour}:${parts.minute}`;
}

/** Tell the customer and the technician about a confirmed visit starting within a day. */
export async function remindConfirmedVisits(
  tx: Tx,
  now: Date,
  mailer?: Mailer,
): Promise<number> {
  const visits = await tx
    .select()
    .from(siteVisits)
    .where(
      and(
        eq(siteVisits.status, 'confirmed'),
        gt(siteVisits.confirmedStartsAt, now.toISOString()),
        lte(
          siteVisits.confirmedStartsAt,
          new Date(now.getTime() + VISIT_WINDOW_MS).toISOString(),
        ),
      ),
    );

  let sent = 0;
  for (const visit of visits) {
    if (!visit.confirmedStartsAt) continue;
    const zone = visitZone(visit.timezone);
    const startsAt = new Date(visit.confirmedStartsAt);
    const urgent = startsAt.getTime() - now.getTime() <= URGENT_WITHIN_MS;
    // At night in the visit's zone the reminder waits for the next run unless the visit is near.
    if (inQuietHours(now, zone) && !urgent) continue;
    const body = `Your site visit starts ${localStamp(startsAt, zone)} (${zone}).`;
    // The start time is in the key, so a rescheduled visit is reminded again.
    const stamp = startsAt.toISOString().replace(/[-:]/g, '').slice(0, 13);

    // The office may have booked the visit, so the customer comes from the job.
    const [job] = await tx
      .select({ customerId: quotationRequests.customerId })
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
      .where(eq(installations.id, visit.installationId));
    const helpers = await tx
      .select({ id: siteVisitHelpers.technicianId })
      .from(siteVisitHelpers)
      .where(eq(siteVisitHelpers.visitId, visit.id));
    const targets = [
      {
        recipientId: job!.customerId,
        targetKind: 'installation',
        targetId: visit.installationId,
      },
      ...[visit.technicianId, ...helpers.map((h) => h.id)]
        .filter((id) => id !== null)
        .map((id) => ({
          recipientId: id,
          targetKind: 'site_visit',
          targetId: visit.id,
        })),
    ];
    for (const target of targets) {
      sent += await send(
        tx,
        mailer,
        target.recipientId,
        `reminder:visit:${visit.id}:${stamp}:${target.recipientId}`,
        'reminder.site_visit',
        'A site visit is coming up',
        body,
        { targetKind: target.targetKind, targetId: target.targetId },
      );
    }
  }
  return sent;
}

/** Yearly check-in for customers whose installer lists maintenance as a service. */
export async function remindMaintenance(
  tx: Tx,
  now: Date,
  mailer?: Mailer,
): Promise<number> {
  const rows = await tx
    .select({
      installationId: installations.id,
      customerId: quotationRequests.customerId,
      services: companies.services,
      completedAt: installationMilestoneEvents.createdAt,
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
    .innerJoin(companies, eq(requestDeliveries.companyId, companies.id))
    .innerJoin(
      installationMilestones,
      and(
        eq(installationMilestones.installationId, installations.id),
        eq(installationMilestones.kind, 'customer_handover'),
        eq(installationMilestones.status, 'completed'),
      ),
    )
    .innerJoin(
      installationMilestoneEvents,
      and(
        eq(installationMilestoneEvents.milestoneId, installationMilestones.id),
        eq(installationMilestoneEvents.toStatus, 'completed'),
      ),
    );

  let sent = 0;
  for (const row of rows) {
    const services = row.services as unknown as string[] | null;
    if (!services || !services.includes('maintenance')) continue;
    const years = Math.floor(
      (now.getTime() - new Date(row.completedAt).getTime()) /
        MAINTENANCE_INTERVAL_MS,
    );
    if (years < 1) continue;
    sent += await send(
      tx,
      mailer,
      row.customerId,
      `reminder:maintenance:${row.installationId}:${years}`,
      'reminder.maintenance',
      'Time for a yearly system check',
      'Your installer offers maintenance; consider booking a yearly check.',
      { targetKind: 'installation', targetId: row.installationId },
    );
  }
  return sent;
}

/** Ported from the FastAPI backend's `app/services/reminders.py`. */
export async function runReminders(
  db: Tx,
  now: Date = new Date(),
  mailer?: Mailer,
): Promise<{ quotations: number; visits: number; maintenance: number }> {
  return db.transaction(async (tx) => ({
    quotations: await remindPendingQuotations(tx, now, mailer),
    visits: await remindConfirmedVisits(tx, now, mailer),
    maintenance: await remindMaintenance(tx, now, mailer),
  }));
}
