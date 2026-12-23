import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { pgError } from '../common/pg-error.js';
import { pageResponse } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import * as schema from '../db/schema/index.js';
import {
  installationAssignments,
  installations,
  outboxEvents,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisitEvents,
  siteVisitSlots,
  siteVisits,
} from '../db/schema/index.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import { eligibleTechnician } from '../technicians/technicians.service.js';
import { SlotError, validateSlots } from './site-visit-rules.js';
import type { Slot, SlotInput } from './site-visit-rules.js';
import { can } from './site-visit-states.js';
import type { SiteVisitAction } from './site-visit-states.js';
import type {
  Accept,
  Cancel,
  Confirm,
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
      // Only company staff are told which technician; the customer sees the time.
      technicianId: staff ? visit.technicianId : null,
      slots: slots.map((slot) => ({
        id: slot.id,
        kind: slot.kind,
        position: slot.position,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      })),
    };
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
      if (error instanceof SlotError)
        throw new ConflictException(error.message);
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
        throw new ConflictException(message);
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
      throw new ConflictException(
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
          status: 'requested',
        });
      } catch (error) {
        if (pgError(error)?.code === '23505') {
          throw new ConflictException(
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
        throw new ConflictException(
          'That slot has already started. Ask for new slots.',
        );
      }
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
    return this.view(tx, visit, staff);
  }

  // ---- company staff ----

  async companyVisits(installationId: string, companyId: string) {
    await installationForScope(this.db, installationId, { companyId });
    return this.list(this.db, installationId, true);
  }

  /** Flat, company-wide list across every installation — backs the standalone Site visits page. */
  async companyFlatList(companyId: string, pagination: PaginationParams) {
    const scope = eq(requestDeliveries.companyId, companyId);
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(siteVisits)
      .innerJoin(
        installations,
        eq(siteVisits.installationId, installations.id),
      )
      .innerJoin(
        quotationRevisions,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .where(scope);
    const rows = await this.db
      .select()
      .from(siteVisits)
      .innerJoin(
        installations,
        eq(siteVisits.installationId, installations.id),
      )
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
      .where(scope)
      .orderBy(desc(siteVisits.createdAt), desc(siteVisits.id))
      .limit(pagination.limit)
      .offset(pagination.offset);

    const items = await Promise.all(
      rows.map(async (row) => {
        const view = await this.view(this.db, row.site_visits, true);
        return {
          ...view,
          district:
            (row.quotation_requests.requirements as { district: string })
              .district ?? null,
        };
      }),
    );
    return pageResponse(pagination, total, items);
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
        throw new ConflictException(
          'That slot has already started. Offer other slots instead.',
        );
      }
      const technician = await eligibleTechnician(
        tx,
        companyId,
        body.technicianId,
      );
      const before = visit.status;
      visit.status = 'confirmed';
      visit.technicianId = technician.id;
      visit.confirmedStartsAt = slot.startsAt;
      visit.confirmedEndsAt = slot.endsAt;
      await this.flushOrClash(
        () =>
          tx
            .update(siteVisits)
            .set({
              status: visit.status,
              technicianId: visit.technicianId,
              confirmedStartsAt: visit.confirmedStartsAt,
              confirmedEndsAt: visit.confirmedEndsAt,
            })
            .where(eq(siteVisits.id, visit.id)),
        'That technician already has a confirmed visit at that time. Choose another.',
      );
      await this.assign(tx, installationId, technician.id, actorId);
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
