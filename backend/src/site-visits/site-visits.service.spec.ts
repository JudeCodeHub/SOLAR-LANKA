import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  conversations,
  companyMemberships,
  installationAssignments,
  installations,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  installationMilestones,
  siteVisitEvents,
  siteVisits,
  notifications,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { Decimal } from '../estimator/decimal.js';
import { CompanyPaymentsService } from '../quotations/company-payments.service.js';
import { RepairChargesService } from '../quotations/repair-charges.service.js';
import { SiteVisitsService } from './site-visits.service.js';

/** Booking a visit, against the real dev database. */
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

  const book = (slot: { startsAt: string; endsAt: string }) =>
    service.bookVisit(installationId, companyId, technicianId, {
      ...slot,
      technicianId,
      helperIds: [],
      includesInstallation: false,
      note: null,
    });

  async function atStep(kind: string) {
    await db
      .update(installationMilestones)
      .set({ kind })
      .where(eq(installationMilestones.installationId, installationId));
  }

  /** A slot in working hours in Asia/Colombo, some days ahead. */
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
      providers: [
        SiteVisitsService,
        RepairChargesService,
        CompanyPaymentsService,
      ],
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
        total: '100000.00',
        requestId,
      })
      .returning();
    revisionId = revision!.id;
    const [installation] = await db
      .insert(installations)
      .values({ id: randomUUID(), acceptedRevisionId: revisionId })
      .returning();
    installationId = installation!.id;
    await db.insert(installationMilestones).values({
      id: randomUUID(),
      installationId,
      position: 1,
      kind: 'site_survey',
      status: 'in_progress',
    });
  });

  afterAll(async () => {
    const visits = await db
      .select({ id: siteVisits.id })
      .from(siteVisits)
      .where(eq(siteVisits.installationId, installationId));
    for (const { id } of visits) {
      await db.delete(siteVisitEvents).where(eq(siteVisitEvents.visitId, id));
      await db.delete(siteVisits).where(eq(siteVisits.id, id));
    }
    await db
      .delete(installationMilestones)
      .where(eq(installationMilestones.installationId, installationId));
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
      .delete(conversations)
      .where(eq(conversations.companyId, companyId));
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, companyId));
    // Saved with the change that caused them, so they go first.
    await db
      .delete(notifications)
      .where(inArray(notifications.recipientId, [customerId, technicianId]));
    await db.delete(appUsers).where(eq(appUsers.id, customerId));
    await db.delete(appUsers).where(eq(appUsers.id, technicianId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  it('books the current step, confirmed at once', async () => {
    const visit = await book(daytimeSlot(3));
    expect(visit).toMatchObject({
      status: 'confirmed',
      purpose: 'survey',
      technicianId,
    });
    const items = await service.calendar(companyId, {
      from: new Date().toISOString(),
      to: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });
    expect(items.find((item) => item.id === visit.id)).toMatchObject({
      district: 'Galle',
    });
    const [forCustomer] = await service.myVisits(installationId, customerId);
    expect(forCustomer).toMatchObject({ technicianId: null });
  });

  it('refuses a second visit at the same time', async () => {
    await expect(book(daytimeSlot(3))).rejects.toThrow(/already has a visit/);
  });

  it('refuses a step that is office work', async () => {
    await atStep('system_design');
    await expect(book(daytimeSlot(4))).rejects.toThrow(/does not need a visit/);
  });

  it('refuses delivery before the advance', async () => {
    await atStep('equipment_delivery');
    await expect(book(daytimeSlot(4))).rejects.toThrow(/advance payment/);
  });

  it('refuses the handover before full payment', async () => {
    await atStep('customer_handover');
    await expect(book(daytimeSlot(4))).rejects.toThrow(/Full payment/);
  });

  it('books one repair at a time on a completed job', async () => {
    await db
      .update(installationMilestones)
      .set({ status: 'completed' })
      .where(eq(installationMilestones.installationId, installationId));
    const repair = await book(daytimeSlot(5));
    expect(repair).toMatchObject({ purpose: 'repair', charge: null });
    await expect(book(daytimeSlot(6))).rejects.toThrow(/already booked/);
  });

  it('takes part payments for a repair charge', async () => {
    const charges = moduleRef.get(RepairChargesService);
    await db
      .update(siteVisits)
      .set({
        status: 'completed',
        completedAt: new Date().toISOString(),
        completedBy: technicianId,
        charge: '4500.00',
      })
      .where(
        and(
          eq(siteVisits.installationId, installationId),
          eq(siteVisits.purpose, 'repair'),
        ),
      );
    const [charge] = await charges.list(companyId);
    expect(charge).toMatchObject({ amount: '4500.00', received: '0.00' });

    const payments = moduleRef.get(CompanyPaymentsService);
    const bill = { visitId: charge!.visitId };
    const pay = (amount: number) =>
      payments.record(companyId, bill, {
        amount: new Decimal(amount),
        paidOn: new Date().toISOString().slice(0, 10),
        method: 'cash',
        reference: null,
      });
    const { id } = await pay(1500);
    await expect(pay(3001)).rejects.toThrow(/more than the amount due/);
    await expect(
      charges.setAmount(companyId, charge!.visitId, 1000),
    ).rejects.toThrow(/less than the amount received/);
    expect(await charges.list(companyId)).toMatchObject([
      { received: '1500.00' },
    ]);
    await payments.remove(companyId, bill, id);
    await charges.setAmount(companyId, charge!.visitId, null);
    expect(await charges.list(companyId)).toEqual([]);
  });
});
