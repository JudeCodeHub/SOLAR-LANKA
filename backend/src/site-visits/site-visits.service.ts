import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  gt,
  gte,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { pgError } from '../common/pg-error.js';
import * as schema from '../db/schema/index.js';
import {
  appUsers,
  installationAssignments,
  installations,
  outboxEvents,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  installationMilestones,
  siteVisitHelpers,
  siteVisits,
  user,
  companyMemberships,
} from '../db/schema/index.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import { eligibleTechnician } from '../technicians/technicians.service.js';
import {
  DEFAULT_TIMEZONE,
  SlotError,
  validateSlots,
} from './site-visit-rules.js';
import { announceVisit } from '../messages/auto-messages.js';
import { requirePayment } from '../installations/step-payments.js';
import { cancelledEvent, recordVisit } from './visit-events.js';
import { PURPOSE_STEP, purposeFor } from './visit-steps.js';
import type { VisitPurpose } from './visit-steps.js';
import { attentionFor, localDay, onLeave } from './site-visit-attention.js';
import { companyLeave, leaveFor } from './technician-leave.js';
import type {
  AvailabilityQuery,
  Book,
  CalendarQuery,
  Cancel,
  Move,
} from './site-visits.schemas.js';

type SiteVisitRow = typeof siteVisits.$inferSelect;

/** Ported from the FastAPI backend's `app/api/routes/site_visits.py`. */
@Injectable()
export class SiteVisitsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private async view(tx: Tx, visit: SiteVisitRow, staff: boolean) {
    const helperIds = staff ? await this.helpers(tx, visit.id) : [];
    // What is wrong with a booking is office business.
    const attention = staff
      ? attentionFor(
          { ...visit, helperIds },
          visit.confirmedStartsAt
            ? await leaveFor(
                tx,
                [visit.technicianId, ...helperIds].filter((id) => id !== null),
                localDay(visit.confirmedStartsAt, visit.timezone),
              )
            : [],
          Date.now(),
          await this.removed(tx, [visit.technicianId, ...helperIds]),
        )
      : [];
    return {
      attention,
      id: visit.id,
      installationId: visit.installationId,
      status: visit.status,
      timezone: visit.timezone,
      note: visit.note,
      createdAt: visit.createdAt,
      confirmedStartsAt: visit.confirmedStartsAt,
      confirmedEndsAt: visit.confirmedEndsAt,
      purpose: visit.purpose,
      includesInstallation: visit.includesInstallation,
      outcome: visit.outcome,
      completedAt: visit.completedAt,
      charge: staff ? visit.charge : null,
      // Only company staff are told which technician; the customer sees the time.
      technicianId: staff ? visit.technicianId : null,
      helperIds,
      completionSummary: staff ? visit.completionSummary : null,
    };
  }

  /** Those booked on a visit whose access has since been removed. */
  private async removed(tx: Tx, crew: (string | null)[]): Promise<string[]> {
    const ids = crew.filter((id) => id !== null);
    if (!ids.length) return [];
    const rows = await tx
      .select({ id: companyMemberships.userId })
      .from(companyMemberships)
      .where(
        and(
          inArray(companyMemberships.userId, ids),
          eq(companyMemberships.status, 'suspended'),
        ),
      );
    return rows.map((row) => row.id);
  }

  private async helpers(tx: Tx, visitId: string): Promise<string[]> {
    const rows = await tx
      .select({ id: siteVisitHelpers.technicianId })
      .from(siteVisitHelpers)
      .where(eq(siteVisitHelpers.visitId, visitId));
    return rows.map((row) => row.id);
  }

  /** Who already has a confirmed visit during this time, as lead or helper. */
  private async busyIds(
    tx: Tx,
    companyId: string,
    startsAt: string,
    endsAt: string,
    excludeVisitId?: string,
  ): Promise<Set<string>> {
    const rows = await tx
      .select({
        lead: siteVisits.technicianId,
        helper: siteVisitHelpers.technicianId,
      })
      .from(siteVisits)
      .innerJoin(installations, eq(siteVisits.installationId, installations.id))
      .innerJoin(
        quotationRevisions,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .leftJoin(siteVisitHelpers, eq(siteVisitHelpers.visitId, siteVisits.id))
      .where(
        and(
          eq(requestDeliveries.companyId, companyId),
          eq(siteVisits.status, 'confirmed'),
          lt(siteVisits.confirmedStartsAt, endsAt),
          gt(siteVisits.confirmedEndsAt, startsAt),
          excludeVisitId ? ne(siteVisits.id, excludeVisitId) : undefined,
        ),
      );
    return new Set(
      rows.flatMap((row) => [row.lead, row.helper]).filter((id) => id !== null),
    );
  }

  /**
   * Refuse if anyone going is already booked. The lock makes two bookings for
   * one company take turns, since helpers are not covered by the database rule.
   * One house cannot receive two visits at once either.
   */
  private async ensureFree(
    tx: Tx,
    companyId: string,
    installationId: string,
    technicianIds: string[],
    startsAt: string,
    endsAt: string,
    excludeVisitId?: string,
  ): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`site_visits:${companyId}`}))`,
    );
    const [sameHouse] = await tx
      .select({ id: siteVisits.id })
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.installationId, installationId),
          eq(siteVisits.status, 'confirmed'),
          lt(siteVisits.confirmedStartsAt, endsAt),
          gt(siteVisits.confirmedEndsAt, startsAt),
          excludeVisitId ? ne(siteVisits.id, excludeVisitId) : undefined,
        ),
      )
      .limit(1);
    if (sameHouse) {
      throw new BusinessConflict(
        'This customer already has a visit at that time.',
      );
    }
    const day = localDay(startsAt, DEFAULT_TIMEZONE);
    const leave = await leaveFor(tx, technicianIds, day);
    if (technicianIds.some((id) => onLeave(leave, id, day))) {
      throw new BusinessConflict('A selected technician is on leave that day.');
    }
    const busy = await this.busyIds(
      tx,
      companyId,
      startsAt,
      endsAt,
      excludeVisitId,
    );
    if (technicianIds.some((id) => busy.has(id))) {
      throw new BusinessConflict(
        'A selected technician already has a visit at that time.',
      );
    }
  }

  /** The lead first, then the helpers, each checked and free. */
  private async crewFor(
    tx: Tx,
    companyId: string,
    installationId: string,
    lead: string,
    helperIds: string[],
    startsAt: string,
    endsAt: string,
    excludeVisitId?: string,
  ) {
    const helpers = [...new Set(helperIds)].filter((id) => id !== lead);
    for (const id of [lead, ...helpers]) {
      await eligibleTechnician(tx, companyId, id);
    }
    await this.ensureFree(
      tx,
      companyId,
      installationId,
      [lead, ...helpers],
      startsAt,
      endsAt,
      excludeVisitId,
    );
    return helpers;
  }

  private async setHelpers(
    tx: Tx,
    visit: SiteVisitRow,
    helperIds: string[],
    by: string,
  ): Promise<void> {
    await tx
      .delete(siteVisitHelpers)
      .where(eq(siteVisitHelpers.visitId, visit.id));
    for (const technicianId of helperIds) {
      await tx
        .insert(siteVisitHelpers)
        .values({ visitId: visit.id, technicianId });
      await this.assign(tx, visit.installationId, technicianId, by);
    }
  }

  private async list(tx: Tx, installationId: string, staff: boolean) {
    const visits = await tx
      .select()
      .from(siteVisits)
      .where(eq(siteVisits.installationId, installationId))
      .orderBy(desc(siteVisits.createdAt), desc(siteVisits.id));
    return Promise.all(visits.map((visit) => this.view(tx, visit, staff)));
  }

  private async removedEvent(
    tx: Tx,
    visit: SiteVisitRow,
    technicianIds: string[],
  ): Promise<void> {
    if (!technicianIds.length) return;
    await tx.insert(outboxEvents).values({
      id: randomUUID(),
      eventKey: `site_visit.removed:${randomUUID()}`,
      eventType: 'site_visit.removed',
      aggregateKind: 'site_visit',
      aggregateId: visit.id,
      payload: { version: 1, visitId: visit.id, technicianIds },
    });
  }

  private async crewOf(tx: Tx, visit: SiteVisitRow): Promise<string[]> {
    const helpers = await this.helpers(tx, visit.id);
    return [visit.technicianId, ...helpers].filter((id) => id !== null);
  }

  /** One outbox event per confirmed time, and one more for each later change. */
  private async confirmedEvent(
    tx: Tx,
    visit: SiteVisitRow,
    change = '',
  ): Promise<void> {
    const stamp = new Date(visit.confirmedStartsAt!)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, '');
    await tx
      .insert(outboxEvents)
      .values({
        id: randomUUID(),
        eventKey: `site_visit.confirmed:${visit.id}:${stamp}${change}`,
        eventType: 'site_visit.confirmed',
        aggregateKind: 'site_visit',
        aggregateId: visit.id,
        payload: { version: 1, visitId: visit.id },
      })
      .onConflictDoNothing({ target: outboxEvents.eventKey });
  }

  /** Write the confirmation; the database refuses a technician double-booking, even in a race. */
  private async flushOrClash<T>(
    action: () => Promise<T>,
    message: string,
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      const pg = pgError(error);
      if (
        pg?.code === '23P01' &&
        pg.constraint === 'ex_site_visits_technician_overlap'
      ) {
        throw new BusinessConflict(message);
      }
      throw error;
    }
  }

  private async lockedVisit(
    tx: Tx,
    installationId: string,
    visitId: string,
  ): Promise<SiteVisitRow> {
    const [visit] = await tx
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.id, visitId),
          eq(siteVisits.installationId, installationId),
        ),
      )
      .for('update');
    if (!visit) throw new NotFoundException();
    return visit;
  }

  /** A confirmed visit also gives the technician sight of the job, if they lack it. */
  private async assign(
    tx: Tx,
    installationId: string,
    technicianId: string,
    by: string,
  ): Promise<void> {
    const [existing] = await tx
      .select({ id: installationAssignments.id })
      .from(installationAssignments)
      .where(
        and(
          eq(installationAssignments.installationId, installationId),
          eq(installationAssignments.technicianId, technicianId),
        ),
      );
    if (!existing) {
      await tx.insert(installationAssignments).values({
        id: randomUUID(),
        installationId,
        technicianId,
        assignedBy: by,
      });
    }
  }

  // ---- customer ----

  async myVisits(installationId: string, customerId: string) {
    await installationForScope(this.db, installationId, { customerId });
    return this.list(this.db, installationId, false);
  }

  private async cancel(
    tx: Tx,
    visit: SiteVisitRow,
    actorId: string,
    body: Cancel,
  ) {
    if (visit.status !== 'confirmed') {
      throw new BusinessConflict('Only a booked visit can be cancelled.');
    }
    const before = visit.status;
    visit.status = 'cancelled';
    await tx
      .update(siteVisits)
      .set({ status: visit.status })
      .where(eq(siteVisits.id, visit.id));
    await recordVisit(
      tx,
      visit,
      actorId,
      'cancelled',
      before,
      body.reason?.trim() || null,
    );
    await cancelledEvent(tx, visit.id, actorId);
    await announceVisit(tx, visit.id, 'cancelled');
    return this.view(tx, visit, true);
  }

  // ---- company staff ----

  async companyVisits(installationId: string, companyId: string) {
    await installationForScope(this.db, installationId, { companyId });
    return this.list(this.db, installationId, true);
  }

  /**
   * The dispatch calendar: every booked visit, with the visits finished between
   * two moments.
   */
  async calendar(companyId: string, { from, to }: CalendarQuery) {
    const rows = await this.db
      .select({
        visit: siteVisits,
        customerName: user.name,
        requirements: quotationRequests.requirements,
        capacityKwp: quotationRevisions.capacityKwp,
      })
      .from(siteVisits)
      .innerJoin(installations, eq(siteVisits.installationId, installations.id))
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
          eq(requestDeliveries.companyId, companyId),
          or(
            // Everything still booked, whichever week it falls in.
            eq(siteVisits.status, 'confirmed'),
            and(
              eq(siteVisits.status, 'completed'),
              gte(siteVisits.confirmedStartsAt, from),
              lt(siteVisits.confirmedStartsAt, to),
            ),
          ),
        ),
      )
      .orderBy(asc(siteVisits.createdAt), desc(siteVisits.id));

    return Promise.all(
      rows.map(async (row) => ({
        ...(await this.view(this.db, row.visit, true)),
        customerName: row.customerName ?? null,
        district: (row.requirements as { district?: string }).district ?? null,
        capacityKwp: row.capacityKwp,
      })),
    );
  }

  async busyTechnicians(companyId: string, query: AvailabilityQuery) {
    const busy = await this.busyIds(
      this.db,
      companyId,
      query.startsAt,
      query.endsAt,
      query.excludeVisitId,
    );
    const day = localDay(query.startsAt, DEFAULT_TIMEZONE);
    const away = await companyLeave(this.db, companyId, day);
    return {
      busy: [...busy],
      onLeave: away.filter((l) => l.startsOn <= day).map((l) => l.technicianId),
    };
  }

  private officeTime(body: { startsAt: string; endsAt: string }, zone: string) {
    try {
      const [slot] = validateSlots([body], zone, new Date(), 0);
      return {
        startsAt: slot!.startsAt.toISOString(),
        endsAt: slot!.endsAt.toISOString(),
      };
    } catch (error) {
      if (error instanceof SlotError)
        throw new BusinessConflict(
          error.message.replace(/^Slot 1: it/, 'The visit'),
        );
      throw error;
    }
  }

  async bookVisit(
    installationId: string,
    companyId: string,
    actorId: string,
    body: Book,
  ) {
    const time = this.officeTime(body, DEFAULT_TIMEZONE);
    return this.db.transaction(async (tx) => {
      const job = await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      if (job.cancelledAt) {
        throw new BusinessConflict('This job has been cancelled.');
      }
      const purpose = await this.purposeNow(tx, installationId);
      if (purpose === 'repair') await this.noOpenRepair(tx, installationId);
      if (body.includesInstallation && purpose !== 'delivery') {
        throw new BusinessConflict(
          'Installation work can only be added to a delivery visit.',
        );
      }
      if (purpose !== 'repair') {
        await requirePayment(tx, installationId, PURPOSE_STEP[purpose]);
      }
      const helpers = await this.crewFor(
        tx,
        companyId,
        installationId,
        body.technicianId,
        body.helperIds,
        time.startsAt,
        time.endsAt,
      );
      const id = randomUUID();
      await this.flushOrClash(
        () =>
          tx.insert(siteVisits).values({
            id,
            installationId,
            requestedBy: actorId,
            status: 'confirmed',
            purpose,
            includesInstallation: body.includesInstallation,
            timezone: DEFAULT_TIMEZONE,
            note: body.note?.trim() || null,
            technicianId: body.technicianId,
            confirmedStartsAt: time.startsAt,
            confirmedEndsAt: time.endsAt,
          }),
        'A selected technician already has a visit at that time.',
      );
      const [visit] = await tx
        .select()
        .from(siteVisits)
        .where(eq(siteVisits.id, id));
      await this.assign(tx, installationId, body.technicianId, actorId);
      await this.setHelpers(tx, visit!, helpers, actorId);
      await recordVisit(tx, visit!, actorId, 'booked', null);
      await this.confirmedEvent(tx, visit!);
      await announceVisit(tx, visit!.id, 'booked');
      return this.view(tx, visit!, true);
    });
  }

  /** What a visit booked today is for: the job's current step, or a repair. */
  private async purposeNow(
    tx: Tx,
    installationId: string,
  ): Promise<VisitPurpose> {
    const steps = await tx
      .select({
        kind: installationMilestones.kind,
        status: installationMilestones.status,
      })
      .from(installationMilestones)
      .where(eq(installationMilestones.installationId, installationId))
      .orderBy(asc(installationMilestones.position));
    const current = steps.find((step) => step.status !== 'completed');
    if (!current) return 'repair';
    const purpose = purposeFor(current.kind);
    if (!purpose) {
      throw new BusinessConflict('The current step does not need a visit.');
    }
    return purpose;
  }

  /** One repair is arranged at a time; a booked one is edited instead. */
  private async noOpenRepair(tx: Tx, installationId: string) {
    const [open] = await tx
      .select({ id: siteVisits.id })
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.installationId, installationId),
          eq(siteVisits.purpose, 'repair'),
          eq(siteVisits.status, 'confirmed'),
        ),
      );
    if (open) {
      throw new BusinessConflict(
        'A service visit is already booked. Edit that visit instead.',
      );
    }
  }

  /** Change the time or the people of a confirmed visit. */
  async moveVisit(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: Move,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      if (visit.status !== 'confirmed') {
        throw new BusinessConflict('Only a booked visit can be changed.');
      }
      if (body.includesInstallation && visit.purpose !== 'delivery') {
        throw new BusinessConflict(
          'Installation work can only be added to a delivery visit.',
        );
      }
      const time = this.officeTime(body, visit.timezone);
      const helpers = await this.crewFor(
        tx,
        companyId,
        installationId,
        body.technicianId,
        body.helperIds,
        time.startsAt,
        time.endsAt,
        visit.id,
      );
      const before = await this.crewOf(tx, visit);
      const after = [body.technicianId, ...helpers];
      const removed = before.filter((id) => !after.includes(id));
      const added = after.filter((id) => !before.includes(id));
      const timeChanged =
        Date.parse(visit.confirmedStartsAt!) !== Date.parse(time.startsAt) ||
        Date.parse(visit.confirmedEndsAt!) !== Date.parse(time.endsAt);
      const leadChanged = visit.technicianId !== body.technicianId;
      const workChanged =
        visit.includesInstallation !== body.includesInstallation;
      visit.technicianId = body.technicianId;
      visit.confirmedStartsAt = time.startsAt;
      visit.confirmedEndsAt = time.endsAt;
      visit.includesInstallation = body.includesInstallation;
      await this.flushOrClash(
        () =>
          tx
            .update(siteVisits)
            .set({
              technicianId: visit.technicianId,
              confirmedStartsAt: time.startsAt,
              confirmedEndsAt: time.endsAt,
              includesInstallation: visit.includesInstallation,
            })
            .where(eq(siteVisits.id, visit.id)),
        'A selected technician already has a visit at that time.',
      );
      await this.assign(tx, installationId, body.technicianId, actorId);
      await this.setHelpers(tx, visit, helpers, actorId);
      await recordVisit(tx, visit, actorId, 'moved', visit.status);
      await this.removedEvent(tx, visit, removed);
      if (
        timeChanged ||
        leadChanged ||
        workChanged ||
        removed.length ||
        added.length
      ) {
        await this.confirmedEvent(tx, visit, `:${randomUUID()}`);
        await announceVisit(tx, visit.id, 'changed', {
          removed,
          // Only a new time concerns the customer.
          customer: timeChanged,
        });
      }
      return this.view(tx, visit, true);
    });
  }

  private async companyVisit(
    tx: Tx,
    installationId: string,
    companyId: string,
    visitId: string,
  ): Promise<SiteVisitRow> {
    await installationForScope(tx, installationId, { companyId });
    return this.lockedVisit(tx, installationId, visitId);
  }

  async companyCancel(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: Cancel,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      return this.cancel(tx, visit, actorId, body);
    });
  }
}
