import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Decimal } from '../estimator/decimal.js';
import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  companyQuotationDefaults,
  installationMilestoneEvents,
  installationMilestones,
  installations,
  quotationLineItems,
  quotationPayments,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  notifications,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { CompanyInboxService } from './company-inbox.service.js';
import { CompanyPaymentsService } from './company-payments.service.js';
import { CompanyQuotationsService } from './company-quotations.service.js';
import {
  DraftTermsInputSchema,
  type DraftTermsInput,
} from './quotation-edit.schemas.js';

/**
 * Exercises the draft -> edit -> send -> revise -> withdraw lifecycle that
 * backs the company-web "Offers" UI (QuotationSection.tsx), against the real
 * dev database. This checks the exact response shapes that frontend code
 * reads (current.quotationId, current.terms.total, revisionNumber, etc.),
 * which company-inbox.service.spec.ts does not cover.
 *
 * Service methods are called directly (not through HTTP), so inputs must
 * already be in the post-Zod-parse shape (Decimal, not raw number) that
 * DraftTermsInputSchema produces for a real request body.
 */
describe('Quotation lifecycle (CompanyInboxService + CompanyQuotationsService)', () => {
  let moduleRef: TestingModule;
  let inbox: CompanyInboxService;
  let quotationsService: CompanyQuotationsService;
  let payments: CompanyPaymentsService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const customerId = randomUUID();
  const requestId = randomUUID();
  let deliveryId: string;
  let quotationId: string;
  const extraRequestIds: string[] = [];

  function terms(overrides: Partial<DraftTermsInput>): DraftTermsInput {
    return {
      lines: [
        {
          kind: 'charge',
          productId: null,
          description: 'Installation labour',
          quantity: new Decimal(1),
          unitPrice: new Decimal(50000),
        },
      ],
      discountKind: 'none',
      discountValue: new Decimal(0),
      taxRatePercent: new Decimal(0),
      capacityKwp: null,
      warrantyTerms: '5 years parts and labour',
      exclusions: 'Excludes scaffolding',
      validityDays: 30,
      notes: null,
      advancePercent: 50,
      ...overrides,
    };
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [
        CompanyInboxService,
        CompanyQuotationsService,
        CompanyPaymentsService,
      ],
    }).compile();

    inbox = moduleRef.get(CompanyInboxService);
    quotationsService = moduleRef.get(CompanyQuotationsService);
    payments = moduleRef.get(CompanyPaymentsService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values({ id: companyId, name: 'Quote Flow Co' });
    await db.insert(appUsers).values({
      id: customerId,
      clerkSubject: `test-quote-customer-${customerId}`,
    });
    await db.insert(quotationRequests).values({
      id: requestId,
      customerId,
      requirements: { district: 'Kandy' },
    });
    const [delivery] = await db
      .insert(requestDeliveries)
      .values({ id: randomUUID(), requestId, companyId })
      .returning();
    deliveryId = delivery!.id;
  });

  afterAll(async () => {
    const requestIds = [requestId, ...extraRequestIds];
    const quotationRows = await db
      .select({ id: quotations.id })
      .from(quotations)
      .innerJoin(
        requestDeliveries,
        eq(requestDeliveries.id, quotations.deliveryId),
      )
      .where(inArray(requestDeliveries.requestId, requestIds));
    const quotationIds = quotationRows.map((q) => q.id);
    if (quotationIds.length > 0) {
      const revisionRows = await db
        .select({ id: quotationRevisions.id })
        .from(quotationRevisions)
        .where(inArray(quotationRevisions.quotationId, quotationIds));
      const revisionIds = revisionRows.map((r) => r.id);
      if (revisionIds.length > 0) {
        const jobs = await db
          .select({ id: installations.id })
          .from(installations)
          .where(inArray(installations.acceptedRevisionId, revisionIds));
        for (const job of jobs) {
          const steps = await db
            .select({ id: installationMilestones.id })
            .from(installationMilestones)
            .where(eq(installationMilestones.installationId, job.id));
          if (steps.length > 0) {
            await db.delete(installationMilestoneEvents).where(
              inArray(
                installationMilestoneEvents.milestoneId,
                steps.map((s) => s.id),
              ),
            );
          }
          await db
            .delete(installationMilestones)
            .where(eq(installationMilestones.installationId, job.id));
          await db.delete(installations).where(eq(installations.id, job.id));
        }
        await db
          .delete(quotationPayments)
          .where(inArray(quotationPayments.revisionId, revisionIds));
        // trg_quotation_line_immutable blocks any mutation of lines whose
        // parent revision isn't 'draft' (sent/revised/withdrawn are frozen),
        // so sent/withdrawn revisions created by this test must be reopened
        // before their lines can be deleted.
        await db
          .update(quotationRevisions)
          .set({ status: 'draft' })
          .where(inArray(quotationRevisions.id, revisionIds));
        await db
          .delete(quotationLineItems)
          .where(inArray(quotationLineItems.revisionId, revisionIds));
      }
      await db
        .delete(quotationRevisions)
        .where(inArray(quotationRevisions.quotationId, quotationIds));
      await db.delete(quotations).where(inArray(quotations.id, quotationIds));
    }
    await db
      .delete(requestDeliveries)
      .where(inArray(requestDeliveries.requestId, requestIds));
    await db
      .delete(quotationRequests)
      .where(inArray(quotationRequests.id, requestIds));
    // Saved with the change that caused them, so they go first.
    await db
      .delete(notifications)
      .where(inArray(notifications.recipientId, [customerId]));
    await db.delete(appUsers).where(eq(appUsers.id, customerId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  /** A fresh delivery with one issued quotation. */
  async function issued() {
    const newRequestId = randomUUID();
    extraRequestIds.push(newRequestId);
    await db.insert(quotationRequests).values({
      id: newRequestId,
      customerId,
      requirements: { district: 'Kandy' },
    });
    const [delivery] = await db
      .insert(requestDeliveries)
      .values({ id: randomUUID(), requestId: newRequestId, companyId })
      .returning();
    const delivery_ = delivery!.id;
    const draft = await inbox.createQuotationDraft(companyId, delivery_);
    await inbox.editQuotationDraft(
      companyId,
      delivery_,
      draft.id,
      terms({ capacityKwp: new Decimal(5) }),
    );
    const sent = await inbox.sendQuotation(companyId, delivery_, draft.id);
    return {
      deliveryId: delivery_,
      quotationId: draft.id,
      revisionId: sent.revisionId,
    };
  }

  const revise = (q: { deliveryId: string; quotationId: string }) =>
    quotationsService.startQuotationRevision(
      companyId,
      q.deliveryId,
      q.quotationId,
    );

  const send = (q: { deliveryId: string; quotationId: string }) =>
    inbox.sendQuotation(companyId, q.deliveryId, q.quotationId);

  const statusOf = async (revisionId: string) => {
    const [row] = await db
      .select({ status: quotationRevisions.status })
      .from(quotationRevisions)
      .where(eq(quotationRevisions.id, revisionId));
    return row!.status;
  };

  const setStatus = (revisionId: string, status: string) =>
    db
      .update(quotationRevisions)
      .set({ status })
      .where(eq(quotationRevisions.id, revisionId));

  /** Sent terms are frozen by a trigger, so reopen before back-dating. */
  async function backdate(revisionId: string) {
    const day = 24 * 60 * 60 * 1000;
    await setStatus(revisionId, 'draft');
    await db
      .update(quotationRevisions)
      .set({
        sentAt: new Date(Date.now() - 40 * day).toISOString(),
        validUntil: new Date(Date.now() - 10 * day).toISOString(),
      })
      .where(eq(quotationRevisions.id, revisionId));
    await setStatus(revisionId, 'sent');
  }

  it('starts a new quotation with the standard warranty and exclusions', async () => {
    await db.insert(companyQuotationDefaults).values({
      companyId,
      warrantyTerms: 'Ten years on panels',
      exclusions: 'Excludes roof repairs',
    });
    const requestWithDefaults = randomUUID();
    extraRequestIds.push(requestWithDefaults);
    await db.insert(quotationRequests).values({
      id: requestWithDefaults,
      customerId,
      requirements: { district: 'Kandy' },
    });
    const [delivery] = await db
      .insert(requestDeliveries)
      .values({ id: randomUUID(), requestId: requestWithDefaults, companyId })
      .returning();
    await inbox.createQuotationDraft(companyId, delivery!.id);
    await expect(
      inbox.currentDeliveryQuotation(companyId, delivery!.id),
    ).resolves.toMatchObject({
      terms: {
        warrantyTerms: 'Ten years on panels',
        exclusions: 'Excludes roof repairs',
      },
    });
    await db
      .delete(companyQuotationDefaults)
      .where(eq(companyQuotationDefaults.companyId, companyId));
  });

  it('starts a draft (revision 1)', async () => {
    const draft = await inbox.createQuotationDraft(companyId, deliveryId);
    expect(draft).toMatchObject({
      deliveryId,
      revisionNumber: 1,
      status: 'draft',
    });
    quotationId = draft.id;
  });

  it('refuses a second draft for the same delivery', async () => {
    await expect(
      inbox.createQuotationDraft(companyId, deliveryId),
    ).rejects.toThrow();
  });

  it('reads the current (draft) quotation in the shape the frontend expects', async () => {
    const current = await inbox.currentDeliveryQuotation(companyId, deliveryId);
    expect(current).toMatchObject({
      quotationId,
      revisionNumber: 1,
      status: 'draft',
      terms: { lines: [], discountKind: 'none' },
    });
  });

  it('saves a draft with one charge line and returns server-calculated totals', async () => {
    const result = await inbox.editQuotationDraft(
      companyId,
      deliveryId,
      quotationId,
      terms({}),
    );
    expect(result.status).toBe('draft');
    expect(result.total).toBe('50000.00');
  });

  it('refuses to send while required fields are incomplete', async () => {
    // capacityKwp is still null from the save above, which sendQuotation requires.
    await expect(
      inbox.sendQuotation(companyId, deliveryId, quotationId),
    ).rejects.toThrow();
  });

  it('sends once capacity is set, freezing the revision', async () => {
    await inbox.editQuotationDraft(
      companyId,
      deliveryId,
      quotationId,
      terms({ capacityKwp: new Decimal(5) }),
    );
    const sent = await inbox.sendQuotation(companyId, deliveryId, quotationId);
    expect(sent).toMatchObject({ status: 'sent', total: '50000.00' });

    const current = await inbox.currentDeliveryQuotation(companyId, deliveryId);
    expect(current.status).toBe('sent');
  });

  it('refuses to edit a sent revision directly', async () => {
    await expect(
      inbox.editQuotationDraft(companyId, deliveryId, quotationId, terms({})),
    ).rejects.toThrow();
  });

  it("starts a revision (revision 2) that the frontend's Revise button calls", async () => {
    await quotationsService.startQuotationRevision(
      companyId,
      deliveryId,
      quotationId,
    );
    const current = await inbox.currentDeliveryQuotation(companyId, deliveryId);
    expect(current).toMatchObject({ revisionNumber: 2, status: 'draft' });
  });

  it('lists revision history with both revisions, newest first', async () => {
    const history = await quotationsService.companyRevisionHistory(
      companyId,
      deliveryId,
      quotationId,
      {
        limit: 20,
        offset: 0,
      },
    );
    expect(history.items.map((r) => r.revisionNumber)).toEqual([2, 1]);
    expect(history.items[1]).toMatchObject({ status: 'sent' });
  });

  it('refuses to withdraw the sent revision while a draft revision is open', async () => {
    const history = await quotationsService.companyRevisionHistory(
      companyId,
      deliveryId,
      quotationId,
      {
        limit: 20,
        offset: 0,
      },
    );
    const sentRevision = history.items.find((r) => r.status === 'sent');
    expect(sentRevision).toBeDefined();
    await expect(
      quotationsService.withdrawQuotationRevision(
        companyId,
        deliveryId,
        quotationId,
        sentRevision!.id,
      ),
    ).rejects.toThrow();
  });

  const listEntry = async (delivery: string) => {
    const list = await quotationsService.companyQuotationsList(companyId, {
      limit: 100,
      offset: 0,
    });
    return list.items.find((item) => item.deliveryId === delivery);
  };

  it('quotes again after an offer has expired', async () => {
    const q = await issued();
    await backdate(q.revisionId);
    await revise(q);
    const current = await inbox.currentDeliveryQuotation(
      companyId,
      q.deliveryId,
    );
    expect(current).toMatchObject({ revisionNumber: 2, status: 'draft' });
    await expect(send(q)).resolves.toMatchObject({ status: 'sent' });
    expect(await statusOf(q.revisionId)).toBe('expired');
  });

  it('quotes again after a withdrawal, keeping the previous details', async () => {
    const q = await issued();
    await quotationsService.withdrawQuotationRevision(
      companyId,
      q.deliveryId,
      q.quotationId,
      q.revisionId,
    );
    await revise(q);
    const current = await inbox.currentDeliveryQuotation(
      companyId,
      q.deliveryId,
    );
    expect(current.terms.total).toBe('50000.00');
    expect(current.terms.lines).toHaveLength(1);
    await expect(send(q)).resolves.toMatchObject({ status: 'sent' });
    expect(await statusOf(q.revisionId)).toBe('withdrawn');
  });

  it('refuses a new price once the customer has accepted', async () => {
    const q = await issued();
    await setStatus(q.revisionId, 'accepted');
    await expect(revise(q)).rejects.toThrow();
  });

  it('refuses to issue an open draft once an earlier price is accepted', async () => {
    const q = await issued();
    await revise(q);
    await setStatus(q.revisionId, 'accepted');
    await expect(send(q)).rejects.toThrow();
  });

  it('saves a draft that has no items yet', async () => {
    const q = await issued();
    await revise(q);
    await expect(
      inbox.editQuotationDraft(
        companyId,
        q.deliveryId,
        q.quotationId,
        terms({ lines: [] }),
      ),
    ).resolves.toMatchObject({ lineCount: 0, total: '0.00' });
    expect(DraftTermsInputSchema.safeParse({ lines: [] }).success).toBe(true);
    await expect(send(q)).rejects.toThrow();
  });

  it('marks a request as accepted in the list and the detail', async () => {
    const q = await issued();
    const find = async () => {
      const list = await inbox.companyInbox(companyId, {
        limit: 100,
        offset: 0,
      });
      return list.items.find((item) => item.id === q.deliveryId);
    };
    expect(await find()).toMatchObject({ accepted: false });
    await setStatus(q.revisionId, 'accepted');
    expect(await find()).toMatchObject({ accepted: true });
    expect(
      await inbox.companyDeliveryDetail(companyId, q.deliveryId),
    ).toMatchObject({ accepted: true });
  });

  it('lists only accepted quotations, even after the request is closed', async () => {
    const pending = await issued();
    expect(await listEntry(pending.deliveryId)).toBeUndefined();

    const q = await issued();
    await revise(q);
    await setStatus(q.revisionId, 'accepted');
    await inbox.closeDelivery(companyId, q.deliveryId);
    expect(await listEntry(q.deliveryId)).toMatchObject({
      revisionId: q.revisionId,
      total: '50000.00',
      district: 'Kandy',
    });
  });

  it('discards an unused new price, leaving the issued one as current', async () => {
    const q = await issued();
    await revise(q);
    const draft = await inbox.currentDeliveryQuotation(companyId, q.deliveryId);
    await quotationsService.discardQuotationDraft(
      companyId,
      q.deliveryId,
      q.quotationId,
      draft.revisionId,
    );
    expect(
      await inbox.currentDeliveryQuotation(companyId, q.deliveryId),
    ).toMatchObject({ revisionId: q.revisionId, status: 'sent' });
    const history = await quotationsService.companyRevisionHistory(
      companyId,
      q.deliveryId,
      q.quotationId,
      { limit: 20, offset: 0 },
    );
    expect(history.items).toHaveLength(1);
  });

  it('never discards an issued quotation', async () => {
    const q = await issued();
    await expect(
      quotationsService.discardQuotationDraft(
        companyId,
        q.deliveryId,
        q.quotationId,
        q.revisionId,
      ),
    ).rejects.toThrow('Only a new price draft can be discarded.');
    expect(await statusOf(q.revisionId)).toBe('sent');
  });

  /** An accepted quotation for LKR 50,000 with a 50% advance. */
  async function accepted() {
    const q = await issued();
    await setStatus(q.revisionId, 'accepted');
    return q;
  }

  const pay = (quotation: string, amount: number) =>
    payments.record(
      companyId,
      { quotationId: quotation },
      {
        amount: new Decimal(amount),
        paidOn: '2026-01-15',
        method: 'bank_transfer',
        reference: null,
      },
    );

  it('keeps the advance percentage with the quotation, 50 by default', async () => {
    const q = await issued();
    const current = await inbox.currentDeliveryQuotation(
      companyId,
      q.deliveryId,
    );
    expect(current.terms.advancePercent).toBe('50.00');
    expect(DraftTermsInputSchema.parse({ lines: [] }).advancePercent).toBe(50);
  });

  it('records payments and shows the money received in the list', async () => {
    const q = await accepted();
    await pay(q.quotationId, 25000);
    await pay(q.quotationId, 10000.5);

    expect(await listEntry(q.deliveryId)).toMatchObject({
      advancePercent: '50.00',
      received: '35000.50',
    });
    const history = await payments.list(companyId, {
      quotationId: q.quotationId,
    });
    expect(history.map((p) => p.amount)).toEqual(['25000.00', '10000.50']);
  });

  it('refuses a payment above the amount still due', async () => {
    const q = await accepted();
    await pay(q.quotationId, 40000);
    await expect(pay(q.quotationId, 10000.01)).rejects.toThrow(
      'The payment is more than the amount due.',
    );
    await expect(pay(q.quotationId, 10000)).resolves.toBeDefined();
  });

  it('takes payments only for accepted quotations of the same company', async () => {
    const pending = await issued();
    await expect(pay(pending.quotationId, 100)).rejects.toThrow('Not Found');
    const q = await accepted();
    await expect(
      payments.list(randomUUID(), { quotationId: q.quotationId }),
    ).rejects.toThrow('Not Found');
  });

  it('removes a payment recorded in error', async () => {
    const q = await accepted();
    const { id } = await pay(q.quotationId, 1000);
    await payments.remove(companyId, { quotationId: q.quotationId }, id);
    expect(
      await payments.list(companyId, { quotationId: q.quotationId }),
    ).toEqual([]);
    expect(await listEntry(q.deliveryId)).toMatchObject({ received: '0.00' });
  });

  it('reports when the installation work is finished', async () => {
    const q = await accepted();
    expect(await listEntry(q.deliveryId)).toMatchObject({
      workFinished: false,
    });
    const installationId = randomUUID();
    await db
      .insert(installations)
      .values({ id: installationId, acceptedRevisionId: q.revisionId });
    const step = (position: number, kind: string, status: string) =>
      db
        .insert(installationMilestones)
        .values({ id: randomUUID(), installationId, position, kind, status });
    await step(1, 'first', 'completed');
    await step(2, 'second', 'in_progress');
    expect(await listEntry(q.deliveryId)).toMatchObject({
      workFinished: false,
    });
    await db
      .update(installationMilestones)
      .set({ status: 'completed' })
      .where(eq(installationMilestones.installationId, installationId));
    expect(await listEntry(q.deliveryId)).toMatchObject({ workFinished: true });
  });

  it('counts the days since the installation work finished', async () => {
    const q = await accepted();
    const installationId = randomUUID();
    const milestoneId = randomUUID();
    await db
      .insert(installations)
      .values({ id: installationId, acceptedRevisionId: q.revisionId });
    await db.insert(installationMilestones).values({
      id: milestoneId,
      installationId,
      position: 1,
      kind: 'first',
      status: 'completed',
    });
    // Steps without a recorded completion have no known finish date.
    expect(await listEntry(q.deliveryId)).toMatchObject({ daysOverdue: null });
    await db.insert(installationMilestoneEvents).values({
      id: randomUUID(),
      milestoneId,
      actorId: customerId,
      fromStatus: 'in_progress',
      toStatus: 'completed',
      createdAt: new Date(Date.now() - 12 * 86_400_000).toISOString(),
    });
    expect(await listEntry(q.deliveryId)).toMatchObject({ daysOverdue: 12 });
  });
});
