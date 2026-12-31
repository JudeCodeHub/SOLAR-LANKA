import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  companyMemberships,
  installationAssignments,
  installations,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisitEvents,
  siteVisitSlots,
  siteVisits,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { SiteVisitsService } from './site-visits.service.js';

/**
 * Exercises the flat, company-wide Site visits list and the confirm flow
 * that backs the standalone company-web Site visits page, against the real
 * dev database.
 */
describe('SiteVisitsService', () => {
  let moduleRef: TestingModule;
  let service: SiteVisitsService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const customerId = randomUUID();
  const technicianId = randomUUID();
  const requestId = randomUUID();
  let deliveryId: string;
  let quotationId: string;
  let revisionId: string;
  let installationId: string;
  let visitId: string;

  function slot(hoursFromNow: number, lengthHours = 2) {
    const start = new Date(Date.now() + hoursFromNow * 3600_000);
    const end = new Date(start.getTime() + lengthHours * 3600_000);
    return { startsAt: start.toISOString(), endsAt: end.toISOString() };
  }

  /** A slot inside 07:00-19:00 Asia/Colombo, at least 48h out to be safely in-hours. */
  function daytimeSlot(daysFromNow: number) {
    const base = new Date();
    base.setUTCDate(base.getUTCDate() + daysFromNow);
    base.setUTCHours(5, 0, 0, 0); // 10:30 in Asia/Colombo (+5:30)
    const end = new Date(base.getTime() + 2 * 3600_000);
    return { startsAt: base.toISOString(), endsAt: end.toISOString() };
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [SiteVisitsService],
    }).compile();

    service = moduleRef.get(SiteVisitsService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values({ id: companyId, name: 'Site Visit Co' });
    await db.insert(appUsers).values([
      { id: customerId, clerkSubject: `test-sv-customer-${customerId}` },
      { id: technicianId, clerkSubject: `test-sv-tech-${technicianId}` },
    ]);
    await db.insert(companyMemberships).values({
      id: randomUUID(),
      userId: technicianId,
      companyId,
      role: 'technician',
      status: 'active',
    });
    await db.insert(quotationRequests).values({
      id: requestId,
      customerId,
      requirements: { district: 'Galle' },
    });
    const [delivery] = await db
      .insert(requestDeliveries)
      .values({ id: randomUUID(), requestId, companyId })
      .returning();
    deliveryId = delivery!.id;
    const [quotation] = await db
      .insert(quotations)
      .values({ id: randomUUID(), deliveryId })
      .returning();
    quotationId = quotation!.id;
    const [revision] = await db
      .insert(quotationRevisions)
      .values({
        id: randomUUID(),
        quotationId,
        revisionNumber: 1,
        status: 'accepted',
        currency: 'LKR',
        requestId,
      })
      .returning();
    revisionId = revision!.id;
    const [installation] = await db
      .insert(installations)
      .values({ id: randomUUID(), acceptedRevisionId: revisionId })
      .returning();
    installationId = installation!.id;
  });

  afterAll(async () => {
    await db
      .delete(siteVisitEvents)
      .where(eq(siteVisitEvents.visitId, visitId));
    await db.delete(siteVisitSlots).where(eq(siteVisitSlots.visitId, visitId));
    await db.delete(siteVisits).where(eq(siteVisits.id, visitId));
    await db
      .delete(installationAssignments)
      .where(eq(installationAssignments.installationId, installationId));
    await db.delete(installations).where(eq(installations.id, installationId));
    await db
      .update(quotationRevisions)
      .set({ status: 'draft' })
      .where(eq(quotationRevisions.id, revisionId));
    await db
      .delete(quotationRevisions)
      .where(eq(quotationRevisions.id, revisionId));
    await db.delete(quotations).where(eq(quotations.id, quotationId));
    await db
      .delete(requestDeliveries)
      .where(eq(requestDeliveries.id, deliveryId));
    await db
      .delete(quotationRequests)
      .where(eq(quotationRequests.id, requestId));
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, companyId));
    await db.delete(appUsers).where(eq(appUsers.id, customerId));
    await db.delete(appUsers).where(eq(appUsers.id, technicianId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  it('lets the customer request a visit with preferred slots', async () => {
    const visit = await service.requestVisit(installationId, customerId, {
      timezone: 'Asia/Colombo',
      slots: [daytimeSlot(3)],
      note: 'Morning preferred',
      purpose: 'survey',
    });
    expect(visit).toMatchObject({ installationId, status: 'requested' });
    expect(visit.slots).toHaveLength(1);
    visitId = visit.id;
  });

  it('lists a waiting request on the dispatch calendar', async () => {
    const items = await service.calendar(companyId, {
      from: new Date().toISOString(),
      to: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });
    expect(items.find((item) => item.id === visitId)).toMatchObject({
      installationId,
      status: 'requested',
      district: 'Galle',
      purpose: 'survey',
    });
  });

  it('confirms the visit with a technician, surfacing the technician only to staff', async () => {
    const list = await service.companyVisits(installationId, companyId);
    const preferredSlot = list[0]!.slots.find((s) => s.kind === 'preferred')!;
    const confirmed = await service.confirmVisit(
      installationId,
      visitId,
      companyId,
      technicianId,
      { slotId: preferredSlot.id, technicianId, helperIds: [] },
    );
    expect(confirmed).toMatchObject({ status: 'confirmed', technicianId });

    const customerView = await service.myVisits(installationId, customerId);
    expect(customerView[0]).toMatchObject({
      status: 'confirmed',
      technicianId: null,
    });
  });

  it('refuses to confirm an already-confirmed visit a second time', async () => {
    const list = await service.companyVisits(installationId, companyId);
    const slotId = list[0]!.slots[0]!.id;
    await expect(
      service.confirmVisit(installationId, visitId, companyId, technicianId, {
        slotId,
        technicianId,
        helperIds: [],
      }),
    ).rejects.toThrow();
  });
});
