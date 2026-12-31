import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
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
  siteVisitEvents,
  siteVisitHelpers,
  siteVisitSlots,
  siteVisits,
  user,
} from '../db/schema/index.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import { eligibleTechnician } from '../technicians/technicians.service.js';
import {
  DEFAULT_TIMEZONE,
  SlotError,
  validateSlots,
} from './site-visit-rules.js';
import type { Slot, SlotInput } from './site-visit-rules.js';
import { can } from './site-visit-states.js';
import type { SiteVisitAction } from './site-visit-states.js';
import type {
  Accept,
  AvailabilityQuery,
  Book,
  CalendarQuery,
  Cancel,
  Confirm,
  Move,
  Propose,
  Reschedule,
  SiteVisitCreate,
} from './site-visits.schemas.js';

type SiteVisitRow = typeof siteVisits.$inferSelect;

/** Ported from the FastAPI backend's `app/api/routes/site_visits.py`. */
@Injectable()
export class SiteVisitsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private async view(tx: Tx, visit: SiteVisitRow, staff: boolean) {
    const slots = await tx
      .select()
      .from(siteVisitSlots)
      .where(eq(siteVisitSlots.visitId, visit.id))
      .orderBy(asc(siteVisitSlots.kind), asc(siteVisitSlots.position));
    return {
      id: visit.id,
      installationId: visit.installationId,
      status: visit.status,
      timezone: visit.timezone,
      note: visit.note,
      createdAt: visit.createdAt,
      confirmedStartsAt: visit.confirmedStartsAt,
      confirmedEndsAt: visit.confirmedEndsAt,
      purpose: visit.purpose,
      outcome: visit.outcome,
      completedAt: visit.completedAt,
      // Only company staff are told which technician; the customer sees the time.
      technicianId: staff ? visit.technicianId : null,
      helperIds: staff ? await this.helpers(tx, visit.id) : [],
      completionSummary: staff ? visit.completionSummary : null,
      slots: slots.map((slot) => ({
        id: slot.id,
        kind: slot.kind,
        position: slot.position,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      })),
    };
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

  private checked(inputs: SlotInput[], zone: string): Slot[] {
    try {
      return validateSlots(inputs, zone, new Date());
    } catch (error) {
      if (error instanceof SlotError) throw new BusinessConflict(error.message);
      throw error;
    }
  }

  private async addSlots(
    tx: Tx,
    visitId: string,
    kind: 'preferred' | 'proposed',
    slots: Slot[],
  ): Promise<void> {
    let position = 1;
    for (const slot of slots) {
      await tx.insert(siteVisitSlots).values({
        id: randomUUID(),
        visitId,
        kind,
        position: position++,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      });
    }
  }

  private async clearSlots(
    tx: Tx,
    visitId: string,
    kind: 'preferred' | 'proposed',
  ): Promise<void> {
    await tx
      .delete(siteVisitSlots)
      .where(
        and(eq(siteVisitSlots.visitId, visitId), eq(siteVisitSlots.kind, kind)),
      );
  }

  private async record(
    tx: Tx,
    visit: SiteVisitRow,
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

  /** One outbox event per confirmed time, so a rescheduled visit is announced again. */
  private async confirmedEvent(tx: Tx, visit: SiteVisitRow): Promise<void> {
    const stamp = new Date(visit.confirmedStartsAt!)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, '');
    await tx
      .insert(outboxEvents)
      .values({
        id: randomUUID(),
        eventKey: `site_visit.confirmed:${visit.id}:${stamp}`,
        eventType: 'site_visit.confirmed',
        aggregateKind: 'site_visit',
        aggregateId: visit.id,
        payload: { version: 1, visitId: visit.id },
      })
      .onConflictDoNothing({ target: outboxEvents.eventKey });
  }

  private async cancelledEvent(
    tx: Tx,
    visit: SiteVisitRow,
    actorId: string,
  ): Promise<void> {
    await tx.insert(outboxEvents).values({
      id: randomUUID(),
      eventKey: `site_visit.cancelled:${visit.id}`,
      eventType: 'site_visit.cancelled',
      aggregateKind: 'site_visit',
      aggregateId: visit.id,
      payload: { version: 1, visitId: visit.id, actorId },
    });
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

  private require(action: SiteVisitAction, visit: SiteVisitRow): void {
    if (!can(action, visit.status)) {
      throw new BusinessConflict(
        `This visit is ${visit.status.replaceAll('_', ' ')}, so that cannot be done.`,
      );
    }
  }

  private unconfirm(visit: SiteVisitRow): void {
    visit.technicianId = null;
    visit.confirmedStartsAt = null;
    visit.confirmedEndsAt = null;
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

  async requestVisit(
    installationId: string,
    userId: string,
    body: SiteVisitCreate,
  ) {
    const slots = this.checked(body.slots, body.timezone);
    const note = body.note?.trim() || null;
    return this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        customerId: userId,
        lock: true,
      });
      const id = randomUUID();
      try {
        await tx.insert(siteVisits).values({
          id,
          installationId,
          requestedBy: userId,
          timezone: body.timezone,
          note,
          purpose: body.purpose,
          status: 'requested',
        });
      } catch (error) {
        if (pgError(error)?.code === '23505') {
          throw new BusinessConflict(
            'A site visit is already waiting for a response.',
          );
        }
        throw error;
      }
      await this.addSlots(tx, id, 'preferred', slots);
      const [visit] = await tx
        .select()
        .from(siteVisits)
        .where(eq(siteVisits.id, id));
      await this.record(tx, visit!, userId, 'requested', null);
      return this.view(tx, visit!, false);
    });
  }

  private async customerVisit(
    tx: Tx,
    installationId: string,
    customerId: string,
    visitId: string,
  ): Promise<SiteVisitRow> {
    await installationForScope(tx, installationId, { customerId });
    return this.lockedVisit(tx, installationId, visitId);
  }

  async acceptAlternative(
    installationId: string,
    visitId: string,
    userId: string,
    body: Accept,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.customerVisit(
        tx,
        installationId,
        userId,
        visitId,
      );
      this.require('accept', visit);
      const [slot] = await tx
        .select()
        .from(siteVisitSlots)
        .where(
          and(
            eq(siteVisitSlots.id, body.slotId),
            eq(siteVisitSlots.visitId, visit.id),
            eq(siteVisitSlots.kind, 'proposed'),
          ),
        );
      if (!slot) throw new NotFoundException();
      if (new Date(slot.startsAt).getTime() <= Date.now()) {
        throw new BusinessConflict(
          'That slot has already started. Ask for new slots.',
        );
      }
      const { companyId } = await this.companyOf(tx, installationId);
      await this.ensureFree(
        tx,
        companyId,
        installationId,
        [visit.technicianId!],
        slot.startsAt,
        slot.endsAt,
        visit.id,
      );
      const before = visit.status;
      visit.status = 'confirmed';
      visit.confirmedStartsAt = slot.startsAt;
      visit.confirmedEndsAt = slot.endsAt;
      await this.record(tx, visit, userId, 'accepted_alternative', before);
      await this.flushOrClash(
        () =>
          tx
            .update(siteVisits)
            .set({
              status: visit.status,
              confirmedStartsAt: visit.confirmedStartsAt,
              confirmedEndsAt: visit.confirmedEndsAt,
            })
            .where(eq(siteVisits.id, visit.id)),
        'That time is no longer available. Ask for new slots or wait for new offers.',
      );
      await this.confirmedEvent(tx, visit);
      return this.view(tx, visit, false);
    });
  }

  async customerReschedule(
    installationId: string,
    visitId: string,
    userId: string,
    body: Reschedule,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.customerVisit(
        tx,
        installationId,
        userId,
        visitId,
      );
      this.require('reschedule', visit);
      const slots = this.checked(body.slots, visit.timezone);
      const before = visit.status;
      this.unconfirm(visit);
      await this.setHelpers(tx, visit, [], userId);
      await this.clearSlots(tx, visit.id, 'proposed');
      await this.clearSlots(tx, visit.id, 'preferred');
      await this.addSlots(tx, visit.id, 'preferred', slots);
      if (body.note !== null) visit.note = body.note.trim() || null;
      visit.status = 'requested';
      await tx
        .update(siteVisits)
        .set({
          technicianId: null,
          confirmedStartsAt: null,
          confirmedEndsAt: null,
          note: visit.note,
          status: visit.status,
        })
        .where(eq(siteVisits.id, visit.id));
      await this.record(tx, visit, userId, 'rescheduled_by_customer', before);
      return this.view(tx, visit, false);
    });
  }

  async customerCancel(
    installationId: string,
    visitId: string,
    userId: string,
    body: Cancel,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.customerVisit(
        tx,
        installationId,
        userId,
        visitId,
      );
      return this.cancel(tx, visit, userId, body, false);
    });
  }

  private async cancel(
    tx: Tx,
    visit: SiteVisitRow,
    actorId: string,
    body: Cancel,
    staff: boolean,
  ) {
    this.require('cancel', visit);
    const before = visit.status;
    visit.status = 'cancelled';
    await tx
      .update(siteVisits)
      .set({ status: visit.status })
      .where(eq(siteVisits.id, visit.id));
    await this.record(
      tx,
      visit,
      actorId,
      'cancelled',
      before,
      body.reason?.trim() || null,
    );
    await this.cancelledEvent(tx, visit, actorId);
    return this.view(tx, visit, staff);
  }

  // ---- company staff ----

  async companyVisits(installationId: string, companyId: string) {
    await installationForScope(this.db, installationId, { companyId });
    return this.list(this.db, installationId, true);
  }

  /**
   * The dispatch calendar: every request still to be answered and every booked
   * visit, with the visits finished between two moments.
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
            // Everything still open, whichever week it falls in.
            inArray(siteVisits.status, [
              'requested',
              'alternatives_offered',
              'confirmed',
            ]),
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
    return { busy: [...busy] };
  }

  private async companyOf(tx: Tx, installationId: string) {
    const [row] = await tx
      .select({ companyId: requestDeliveries.companyId })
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
      .where(eq(installations.id, installationId));
    return row!;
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
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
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
            purpose: body.purpose,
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
      await this.record(tx, visit!, actorId, 'booked', null);
      await this.confirmedEvent(tx, visit!);
      return this.view(tx, visit!, true);
    });
  }

  /** Change the time or the people of a confirmed visit, keeping the reason. */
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
        throw new BusinessConflict('Only a confirmed visit can be moved.');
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
      visit.technicianId = body.technicianId;
      visit.confirmedStartsAt = time.startsAt;
      visit.confirmedEndsAt = time.endsAt;
      await this.flushOrClash(
        () =>
          tx
            .update(siteVisits)
            .set({
              technicianId: visit.technicianId,
              confirmedStartsAt: time.startsAt,
              confirmedEndsAt: time.endsAt,
            })
            .where(eq(siteVisits.id, visit.id)),
        'A selected technician already has a visit at that time.',
      );
      await this.assign(tx, installationId, body.technicianId, actorId);
      await this.setHelpers(tx, visit, helpers, actorId);
      await this.record(tx, visit, actorId, 'moved', visit.status, body.reason);
      await this.confirmedEvent(tx, visit);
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

  async confirmVisit(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: Confirm,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      this.require('confirm', visit);
      const [slot] = await tx
        .select()
        .from(siteVisitSlots)
        .where(
          and(
            eq(siteVisitSlots.id, body.slotId),
            eq(siteVisitSlots.visitId, visit.id),
            eq(siteVisitSlots.kind, 'preferred'),
          ),
        );
      if (!slot) throw new NotFoundException();
      if (new Date(slot.startsAt).getTime() <= Date.now()) {
        throw new BusinessConflict(
          'That slot has already started. Offer other slots instead.',
        );
      }
      const helpers = await this.crewFor(
        tx,
        companyId,
        installationId,
        body.technicianId,
        body.helperIds,
        slot.startsAt,
        slot.endsAt,
        visit.id,
      );
      const before = visit.status;
      visit.status = 'confirmed';
      visit.purpose = body.purpose ?? visit.purpose;
      visit.technicianId = body.technicianId;
      visit.confirmedStartsAt = slot.startsAt;
      visit.confirmedEndsAt = slot.endsAt;
      await this.flushOrClash(
        () =>
          tx
            .update(siteVisits)
            .set({
              status: visit.status,
              purpose: visit.purpose,
              technicianId: visit.technicianId,
              confirmedStartsAt: visit.confirmedStartsAt,
              confirmedEndsAt: visit.confirmedEndsAt,
            })
            .where(eq(siteVisits.id, visit.id)),
        'That technician already has a confirmed visit at that time. Choose another.',
      );
      await this.assign(tx, installationId, body.technicianId, actorId);
      await this.setHelpers(tx, visit, helpers, actorId);
      await this.record(tx, visit, actorId, 'confirmed', before);
      await this.confirmedEvent(tx, visit);
      return this.view(tx, visit, true);
    });
  }

  async proposeAlternatives(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: Propose,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      this.require('propose', visit);
      const slots = this.checked(body.slots, visit.timezone);
      const technician = await eligibleTechnician(
        tx,
        companyId,
        body.technicianId,
      );
      const before = visit.status;
      this.unconfirm(visit);
      await this.setHelpers(tx, visit, [], actorId);
      await this.clearSlots(tx, visit.id, 'proposed');
      await this.addSlots(tx, visit.id, 'proposed', slots);
      visit.status = 'alternatives_offered';
      visit.technicianId = technician.id;
      await tx
        .update(siteVisits)
        .set({
          status: visit.status,
          technicianId: visit.technicianId,
          confirmedStartsAt: null,
          confirmedEndsAt: null,
        })
        .where(eq(siteVisits.id, visit.id));
      await this.record(tx, visit, actorId, 'proposed_alternatives', before);
      return this.view(tx, visit, true);
    });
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
      return this.cancel(tx, visit, actorId, body, true);
    });
  }
}
