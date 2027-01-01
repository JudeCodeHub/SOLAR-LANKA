import { randomUUID } from 'node:crypto';

import { and, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { LocalPrivateStorage } from '../common/private-storage.js';
import {
  appUsers,
  companyMemberships,
  installationMilestones,
  installations,
  notifications,
  outboxEvents,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisitHelpers,
  siteVisits,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type { LiveGateway } from '../live/live.gateway.js';
import type { Mailer } from '../mail/email-delivery.js';
import { emailOnce } from '../mail/email-delivery.js';
import { preferencesFor } from '../notifications/notification-preferences.js';
import { OFFICE_EVENTS } from '../notifications/office-events.js';
import type { OfficeEvent } from '../notifications/office-events.js';
import { buildExport, EXPORT_EVENT } from './quotation-export.service.js';

type Tx = NodePgDatabase<typeof schema>;

async function customerAndCompany(
  tx: Tx,
  installationId: string,
): Promise<{ customerId: string; companyId: string }> {
  const [row] = await tx
    .select({
      customerId: quotationRequests.customerId,
      companyId: requestDeliveries.companyId,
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
    .where(eq(installations.id, installationId));
  if (!row) throw new Error('Installation for outbox event was not found');
  return row;
}

async function activeUserIds(tx: Tx, userIds: string[]): Promise<string[]> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return [];
  const rows = await tx
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(
      and(
        inArray(appUsers.id, ids),
        eq(appUsers.isSuspended, false),
        eq(appUsers.providerState, 'active'),
      ),
    );
  const live = new Set(rows.map((r) => r.id));
  return ids.filter((id) => live.has(id));
}

/** The people who run the office. Technicians use their own app. */
async function officeStaff(tx: Tx, companyId: string): Promise<string[]> {
  const rows = await tx
    .select({ id: appUsers.id })
    .from(appUsers)
    .innerJoin(companyMemberships, eq(companyMemberships.userId, appUsers.id))
    .where(
      and(
        eq(companyMemberships.companyId, companyId),
        eq(companyMemberships.status, 'active'),
        ne(companyMemberships.role, 'technician'),
        eq(appUsers.isSuspended, false),
        eq(appUsers.providerState, 'active'),
      ),
    );
  return rows.map((row) => row.id);
}

async function recipients(
  tx: Tx,
  event: typeof outboxEvents.$inferSelect,
): Promise<string[]> {
  const { customerId, companyId } = await customerAndCompany(
    tx,
    event.aggregateId,
  );
  const [activeCustomer] = await tx
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.id, customerId),
        eq(appUsers.isSuspended, false),
        eq(appUsers.providerState, 'active'),
      ),
    );

  if (event.eventType === 'installation.milestone_changed') {
    const milestoneId = (event.payload as Record<string, unknown>).milestoneId;
    if (typeof milestoneId !== 'string') {
      throw new Error('Milestone outbox reference is invalid');
    }
    const [milestone] = await tx
      .select({ id: installationMilestones.id })
      .from(installationMilestones)
      .where(
        and(
          eq(installationMilestones.id, milestoneId),
          eq(installationMilestones.installationId, event.aggregateId),
        ),
      );
    if (!milestone) throw new Error('Milestone outbox reference is invalid');
    return activeCustomer ? [activeCustomer.id] : [];
  }
  if (event.eventType !== 'quotation.accepted') {
    throw new Error('Unsupported outbox event type');
  }
  const combined = [
    ...(activeCustomer ? [activeCustomer.id] : []),
    ...(await officeStaff(tx, companyId)),
  ];
  return [...new Set(combined)];
}

const QUOTATION_SENT = 'quotation.sent';
const VISIT_CONFIRMED = 'site_visit.confirmed';
const VISIT_CANCELLED = 'site_visit.cancelled';
/** For technicians taken off a visit, who are no longer on it to be found. */
const VISIT_REMOVED = 'site_visit.removed';

/** Which app a notification belongs to. */
type App = 'company_web' | 'customer_app' | 'technician_app';

interface Target {
  recipientId: string;
  targetKind: string;
  targetId: string;
  app: App;
}

async function sentPlan(
  tx: Tx,
  event: typeof outboxEvents.$inferSelect,
): Promise<{ targets: Target[]; title: string; body: string }> {
  const [row] = await tx
    .select({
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
        eq(quotationRevisions.id, event.aggregateId),
        isNotNull(quotationRevisions.sentAt),
      ),
    );
  if (!row) throw new Error('Quotation outbox reference is invalid');
  const active = await activeUserIds(tx, [row.customerId]);
  const targets = active.map((id) => ({
    recipientId: id,
    targetKind: 'request',
    targetId: row.requestId,
    app: 'customer_app' as const,
  }));
  return {
    targets,
    title: 'You have a new offer',
    body: 'A company has sent you an offer to review.',
  };
}

async function visitPlan(
  tx: Tx,
  event: typeof outboxEvents.$inferSelect,
): Promise<{ targets: Target[]; title: string; body: string }> {
  const [visit] = await tx
    .select()
    .from(siteVisits)
    .where(eq(siteVisits.id, event.aggregateId));
  if (!visit) throw new Error('Site visit outbox reference is invalid');
  const cancelled = event.eventType === VISIT_CANCELLED;
  let targets: Target[] = [];
  if (visit.status === (cancelled ? 'cancelled' : 'confirmed')) {
    // The office may have booked the visit, so the customer comes from the job.
    const { customerId } = await customerAndCompany(tx, visit.installationId);
    const helpers = await tx
      .select({ id: siteVisitHelpers.technicianId })
      .from(siteVisitHelpers)
      .where(eq(siteVisitHelpers.visitId, visit.id));
    targets = [
      {
        recipientId: customerId,
        targetKind: 'installation',
        targetId: visit.installationId,
        app: 'customer_app',
      },
      ...[visit.technicianId, ...helpers.map((h) => h.id)]
        .filter((id) => id !== null)
        .map((id) => ({
          recipientId: id,
          targetKind: 'site_visit',
          targetId: visit.id,
          app: 'technician_app' as const,
        })),
    ];
    // The person who cancelled already knows.
    const actorId = (event.payload as Record<string, unknown>).actorId;
    const live = new Set(
      await activeUserIds(
        tx,
        targets.map((t) => t.recipientId),
      ),
    );
    targets = targets.filter(
      (t) => live.has(t.recipientId) && t.recipientId !== actorId,
    );
  }
  return cancelled
    ? {
        targets,
        title: 'Your site visit is cancelled',
        body: 'A site visit has been cancelled.',
      }
    : {
        targets,
        title: 'Your site visit is confirmed',
        body: 'A site visit has been confirmed for you.',
      };
}

type Event = typeof outboxEvents.$inferSelect;

/** Who is told about an event, and in what words. */
async function planFor(
  tx: Tx,
  event: Event,
): Promise<{ targets: Target[]; title: string; body: string }> {
  if (event.eventType in OFFICE_EVENTS) {
    const plan = OFFICE_EVENTS[event.eventType as OfficeEvent];
    const { companyId, actorId } = event.payload as {
      companyId: string;
      actorId: string;
    };
    const targets = (await officeStaff(tx, companyId))
      .filter((id) => id !== actorId)
      .map((recipientId) => ({
        recipientId,
        targetKind: plan.target,
        targetId: event.aggregateId,
        app: 'company_web' as const,
      }));
    return { targets, title: plan.title, body: plan.body };
  }
  if (event.eventType === QUOTATION_SENT) return sentPlan(tx, event);
  if (event.eventType === VISIT_REMOVED) {
    const { technicianIds } = event.payload as { technicianIds: string[] };
    return {
      targets: (await activeUserIds(tx, technicianIds)).map((recipientId) => ({
        recipientId,
        targetKind: 'site_visit',
        targetId: event.aggregateId,
        app: 'technician_app' as const,
      })),
      title: 'You are no longer on a site visit',
      body: 'A site visit has been taken off your schedule.',
    };
  }
  if (
    event.eventType === VISIT_CONFIRMED ||
    event.eventType === VISIT_CANCELLED
  ) {
    return visitPlan(tx, event);
  }

  const accepted = event.eventType === 'quotation.accepted';
  const ids = await recipients(tx, event);
  const { customerId } = await customerAndCompany(tx, event.aggregateId);
  return {
    targets: ids.map((recipientId) => ({
      recipientId,
      targetKind: 'installation',
      targetId: event.aggregateId,
      app: recipientId === customerId ? 'customer_app' : 'company_web',
    })),
    title: accepted ? 'Quotation accepted' : 'Installation progress updated',
    body: accepted
      ? 'A quotation was accepted for your installation.'
      : 'An installation milestone was updated.',
  };
}

/**
 * Save the notifications for an event. Safe to repeat: each person has at most
 * one per event. A kind someone hides on screen is kept, but shown in no app.
 */
export async function saveNotifications(tx: Tx, event: Event) {
  const plan = await planFor(tx, event);
  for (const target of plan.targets) {
    const { mutedScreenKinds } = await preferencesFor(tx, target.recipientId);
    // Messages have the Inbox and its own unread mark, not the bell.
    const hidden =
      event.eventType === 'message.received' ||
      mutedScreenKinds.includes(event.eventType);
    await tx
      .insert(notifications)
      .values({
        id: randomUUID(),
        recipientId: target.recipientId,
        dedupeKey: `${event.eventKey}:${target.recipientId}`,
        kind: event.eventType,
        title: plan.title,
        body: plan.body,
        targetKind: target.targetKind,
        targetId: target.targetId,
        targetApps: hidden ? [] : [target.app],
        // Dated when it happened, even if it is saved later.
        createdAt: event.createdAt,
      })
      .onConflictDoNothing({ target: notifications.dedupeKey });
  }
  return plan;
}

/**
 * Deliver one event: build an export, or send its notifications to open apps
 * and by email. Safe to repeat.
 * Ported from the FastAPI backend's `app/services/workflow_notifications.py`.
 * Returns false for a replay; marks the row failed and rethrows on error, for the caller to retry.
 */
export async function processWorkflowEvent(
  db: Tx,
  eventKey: string,
  options: {
    storage?: LocalPrivateStorage;
    mailer?: Mailer;
    live?: Pick<LiveGateway, 'emit'>;
  } = {},
): Promise<boolean> {
  try {
    return await db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.eventKey, eventKey))
        .for('update');
      if (!event) throw new Error('Outbox event was not found');
      if (event.status === 'delivered') return false;

      if (event.eventType === EXPORT_EVENT) {
        if (!options.storage) {
          throw new Error('Private storage is required for exports');
        }
        await buildExport(
          tx,
          String((event.payload as Record<string, unknown>).exportId),
          options.storage,
        );
      } else {
        const { targets, title, body } = await saveNotifications(tx, event);
        for (const target of targets) {
          const key = `${event.eventKey}:${target.recipientId}`;
          const [saved] = await tx
            .select()
            .from(notifications)
            .where(eq(notifications.dedupeKey, key));
          if (saved && saved.targetApps.length > 0) {
            options.live?.emit(target.recipientId, 'notification.new', saved);
          }
          if (options.mailer) {
            await emailOnce(tx, options.mailer, {
              recipientId: target.recipientId,
              dedupeKey: key,
              kind: event.eventType,
              subject: title,
              body,
            });
          }
        }
      }

      await tx
        .update(outboxEvents)
        .set({
          status: 'delivered',
          processedAt: new Date().toISOString(),
          lastError: null,
          attempts: event.attempts + 1,
        })
        .where(eq(outboxEvents.id, event.id));
      return true;
    });
  } catch (error) {
    await db
      .update(outboxEvents)
      .set({
        status: 'failed',
        attempts: sql`${outboxEvents.attempts} + 1`,
        lastError: error instanceof Error ? error.constructor.name : 'Error',
      })
      .where(eq(outboxEvents.eventKey, eventKey));
    throw error;
  }
}
