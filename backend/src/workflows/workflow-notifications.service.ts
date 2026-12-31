import { randomUUID } from 'node:crypto';

import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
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
  supportCaseAssignments,
  supportCases,
  supportCaseUpdates,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type { Mailer } from '../mail/email-delivery.js';
import { emailOnce } from '../mail/email-delivery.js';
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
  const staff = await tx
    .select({ id: appUsers.id })
    .from(appUsers)
    .innerJoin(companyMemberships, eq(companyMemberships.userId, appUsers.id))
    .where(
      and(
        eq(companyMemberships.companyId, companyId),
        eq(companyMemberships.status, 'active'),
        eq(appUsers.isSuspended, false),
        eq(appUsers.providerState, 'active'),
      ),
    );
  const combined = [
    ...(activeCustomer ? [activeCustomer.id] : []),
    ...staff.map((s) => s.id),
  ];
  return [...new Set(combined)];
}

const SUPPORT_EVENT = 'support.case_updated';
const QUOTATION_SENT = 'quotation.sent';
const VISIT_CONFIRMED = 'site_visit.confirmed';
const VISIT_CANCELLED = 'site_visit.cancelled';

interface Target {
  recipientId: string;
  targetKind: string;
  targetId: string;
}

async function supportPlan(
  tx: Tx,
  event: typeof outboxEvents.$inferSelect,
): Promise<{
  recipientIds: string[];
  title: string;
  body: string;
  targetKind: string;
  targetId: string;
}> {
  const updateId = String((event.payload as Record<string, unknown>).updateId);
  const [update] = await tx
    .select()
    .from(supportCaseUpdates)
    .where(eq(supportCaseUpdates.id, updateId));
  const [supportCase] = await tx
    .select()
    .from(supportCases)
    .where(eq(supportCases.id, event.aggregateId));
  if (!update || !supportCase || update.caseId !== supportCase.id) {
    throw new Error('Support outbox reference is invalid');
  }
  const staff = await tx
    .select({ id: companyMemberships.userId })
    .from(companyMemberships)
    .where(
      and(
        eq(companyMemberships.companyId, supportCase.companyId),
        eq(companyMemberships.status, 'active'),
        inArray(companyMemberships.role, ['company_admin', 'sales']),
      ),
    );
  const technicians = await tx
    .select({ id: supportCaseAssignments.technicianId })
    .from(supportCaseAssignments)
    .innerJoin(
      companyMemberships,
      and(
        eq(companyMemberships.userId, supportCaseAssignments.technicianId),
        eq(companyMemberships.companyId, supportCase.companyId),
      ),
    )
    .where(
      and(
        eq(supportCaseAssignments.caseId, supportCase.id),
        eq(companyMemberships.status, 'active'),
        eq(companyMemberships.role, 'technician'),
      ),
    );

  let recipientIds: string[];
  let title: string;
  let body: string;
  if (update.kind === 'assigned' || update.kind === 'unassigned') {
    // Only the technician concerned is told about their own assignment.
    recipientIds = update.subjectId ? [update.subjectId] : [];
    title =
      update.kind === 'assigned'
        ? 'Support request assigned to you'
        : 'Removed from a support request';
    body = 'Open it to see the problem reported.';
  } else {
    recipientIds = [...staff.map((s) => s.id), ...technicians.map((t) => t.id)];
    if (update.shared) recipientIds.push(supportCase.customerId);
    title =
      update.kind === 'status'
        ? 'Support request status changed'
        : 'New update on a support request';
    body = 'Open the support request to read it.';
  }
  // The person who made the change already knows.
  recipientIds = recipientIds.filter((id) => id !== update.actorId);
  const active = await activeUserIds(tx, recipientIds);
  return {
    recipientIds: active,
    title,
    body,
    targetKind: 'support_case',
    targetId: supportCase.id,
  };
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
      },
      ...[visit.technicianId, ...helpers.map((h) => h.id)]
        .filter((id) => id !== null)
        .map((id) => ({
          recipientId: id,
          targetKind: 'site_visit',
          targetId: visit.id,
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

/**
 * Idempotently turn trusted outbox records into recipient-owned notifications.
 * Ported from the FastAPI backend's `app/services/workflow_notifications.py`.
 * Returns false for a replay; marks the row failed and rethrows on error, for the caller to retry.
 */
export async function processWorkflowEvent(
  db: Tx,
  eventKey: string,
  options: { storage?: LocalPrivateStorage; mailer?: Mailer } = {},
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

      let targets: Target[] = [];
      let title = '';
      let body = '';

      if (event.eventType === EXPORT_EVENT) {
        if (!options.storage) {
          throw new Error('Private storage is required for exports');
        }
        await buildExport(
          tx,
          String((event.payload as Record<string, unknown>).exportId),
          options.storage,
        );
      } else if (event.eventType === SUPPORT_EVENT) {
        const plan = await supportPlan(tx, event);
        targets = plan.recipientIds.map((recipientId) => ({
          recipientId,
          targetKind: plan.targetKind,
          targetId: plan.targetId,
        }));
        title = plan.title;
        body = plan.body;
      } else if (event.eventType === QUOTATION_SENT) {
        const plan = await sentPlan(tx, event);
        targets = plan.targets;
        title = plan.title;
        body = plan.body;
      } else if (
        event.eventType === VISIT_CONFIRMED ||
        event.eventType === VISIT_CANCELLED
      ) {
        const plan = await visitPlan(tx, event);
        targets = plan.targets;
        title = plan.title;
        body = plan.body;
      } else {
        if (event.eventType === 'quotation.accepted') {
          title = 'Quotation accepted';
          body = 'A quotation was accepted for your installation.';
        } else {
          title = 'Installation progress updated';
          body = 'An installation milestone was updated.';
        }
        const ids = await recipients(tx, event);
        targets = ids.map((recipientId) => ({
          recipientId,
          targetKind: 'installation',
          targetId: event.aggregateId,
        }));
      }

      for (const target of targets) {
        const key = `${event.eventKey}:${target.recipientId}`;
        await tx
          .insert(notifications)
          .values({
            id: randomUUID(),
            recipientId: target.recipientId,
            dedupeKey: key,
            kind: event.eventType,
            title,
            body,
            targetKind: target.targetKind,
            targetId: target.targetId,
          })
          .onConflictDoNothing({ target: notifications.dedupeKey });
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
