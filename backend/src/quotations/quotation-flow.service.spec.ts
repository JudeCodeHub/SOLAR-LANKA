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
  quotationLineItems,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { CompanyInboxService } from './company-inbox.service.js';
import { CompanyQuotationsService } from './company-quotations.service.js';
import type { DraftTermsInput } from './quotation-edit.schemas.js';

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
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const customerId = randomUUID();
  const requestId = randomUUID();
  let deliveryId: string;
  let quotationId: string;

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
      ...overrides,
    };
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyInboxService, CompanyQuotationsService],
    }).compile();

    inbox = moduleRef.get(CompanyInboxService);
    quotationsService = moduleRef.get(CompanyQuotationsService);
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
    const quotationRows = await db
      .select({ id: quotations.id })
      .from(quotations)
      .where(eq(quotations.deliveryId, deliveryId));
    const quotationIds = quotationRows.map((q) => q.id);
    if (quotationIds.length > 0) {
      const revisionRows = await db
        .select({ id: quotationRevisions.id })
        .from(quotationRevisions)
        .where(inArray(quotationRevisions.quotationId, quotationIds));
      const revisionIds = revisionRows.map((r) => r.id);
      if (revisionIds.length > 0) {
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
      .where(eq(requestDeliveries.requestId, requestId));
    await db
      .delete(quotationRequests)
      .where(eq(quotationRequests.id, requestId));
    await db.delete(appUsers).where(eq(appUsers.id, customerId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  it('starts a draft (revision 1)', async () => {
    const draft = await inbox.createQuotationDraft(companyId, deliveryId);
    expect(draft).toMatchObject({ deliveryId, revisionNumber: 1, status: 'draft' });
    quotationId = draft.id;
  });

  it('refuses a second draft for the same delivery', async () => {
    await expect(inbox.createQuotationDraft(companyId, deliveryId)).rejects.toThrow();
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
    const result = await inbox.editQuotationDraft(companyId, deliveryId, quotationId, terms({}));
    expect(result.status).toBe('draft');
    expect(result.total).toBe('50000.00');
  });

  it('refuses to send while required fields are incomplete', async () => {
    // capacityKwp is still null from the save above, which sendQuotation requires.
    await expect(inbox.sendQuotation(companyId, deliveryId, quotationId)).rejects.toThrow();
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
    await quotationsService.startQuotationRevision(companyId, deliveryId, quotationId);
    const current = await inbox.currentDeliveryQuotation(companyId, deliveryId);
    expect(current).toMatchObject({ revisionNumber: 2, status: 'draft' });
  });

  it('lists revision history with both revisions, newest first', async () => {
    const history = await quotationsService.companyRevisionHistory(companyId, deliveryId, quotationId, {
      limit: 20,
      offset: 0,
    });
    expect(history.items.map((r) => r.revisionNumber)).toEqual([2, 1]);
    expect(history.items[1]).toMatchObject({ status: 'sent' });
  });

  it('refuses to withdraw the sent revision while a draft revision is open', async () => {
    const history = await quotationsService.companyRevisionHistory(companyId, deliveryId, quotationId, {
      limit: 20,
      offset: 0,
    });
    const sentRevision = history.items.find((r) => r.status === 'sent');
    expect(sentRevision).toBeDefined();
    await expect(
      quotationsService.withdrawQuotationRevision(companyId, deliveryId, quotationId, sentRevision!.id),
    ).rejects.toThrow();
  });

  it('lists this quotation in the company-wide flat Offers list', async () => {
    const list = await quotationsService.companyQuotationsList(companyId, {
      limit: 20,
      offset: 0,
    });
    const entry = list.items.find((item) => item.quotationId === quotationId);
    expect(entry).toMatchObject({
      deliveryId,
      revisionNumber: 2,
      status: 'draft',
      district: 'Kandy',
    });
  });
});
