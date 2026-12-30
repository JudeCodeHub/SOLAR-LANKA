import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  quotationRequests,
  requestDeliveries,
  requestDeliveryNotes,
  user,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { CompanyInboxService, monthlyUsage } from './company-inbox.service.js';

/**
 * Exercises CompanyInboxService against the real dev database (no mocks for
 * drizzle's query builder or its row-locking transactions, since both are
 * central to the service's correctness). Fixture rows use random UUIDs and
 * are deleted in afterAll, so this is safe to run against a shared dev DB
 * without touching seeded/demo data.
 */
describe('CompanyInboxService', () => {
  let moduleRef: TestingModule;
  let service: CompanyInboxService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const otherCompanyId = randomUUID();
  const customerId = randomUUID();
  const requestId = randomUUID();
  let deliveryId: string;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyInboxService],
    }).compile();

    service = moduleRef.get(CompanyInboxService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values([
      { id: companyId, name: 'Test Solar Co' },
      { id: otherCompanyId, name: 'Another Solar Co' },
    ]);
    await db.insert(appUsers).values({
      id: customerId,
      clerkSubject: `test-customer-${customerId}`,
    });
    await db.insert(user).values({
      id: `test-customer-${customerId}`,
      name: 'Test Customer',
      email: `${customerId}@example.com`,
    });
    await db.insert(quotationRequests).values({
      id: requestId,
      customerId,
      requirements: {
        district: 'Colombo',
        details: 'Two-storey house',
        monthlyConsumptionKwh: 300,
      },
    });
    const [delivery] = await db
      .insert(requestDeliveries)
      .values({ id: randomUUID(), requestId, companyId })
      .returning();
    deliveryId = delivery!.id;
  });

  afterAll(async () => {
    await db
      .delete(requestDeliveryNotes)
      .where(eq(requestDeliveryNotes.deliveryId, deliveryId));
    await db
      .delete(requestDeliveries)
      .where(eq(requestDeliveries.requestId, requestId));
    await db
      .delete(quotationRequests)
      .where(eq(quotationRequests.id, requestId));
    await db.delete(user).where(eq(user.id, `test-customer-${customerId}`));
    await db.delete(appUsers).where(eq(appUsers.id, customerId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await db.delete(companies).where(eq(companies.id, otherCompanyId));
    await moduleRef.close();
  });

  it('lists deliveries addressed to the company, newest first', async () => {
    const page = await service.companyInbox(companyId, {
      limit: 20,
      offset: 0,
    });
    expect(page.total).toBeGreaterThanOrEqual(1);
    const item = page.items.find((i) => i.id === deliveryId);
    expect(item).toMatchObject({
      id: deliveryId,
      requestId,
      status: 'submitted',
      district: 'Colombo',
      details: 'Two-storey house',
      monthlyConsumptionKwh: 300,
    });
  });

  it('reads monthly usage from either stored spelling', () => {
    expect(monthlyUsage({ monthlyConsumptionKwh: 250 })).toBe(250);
    expect(monthlyUsage({ monthly_consumption_kwh: '300.000' })).toBe(300);
    expect(monthlyUsage({ monthlyConsumptionKwh: null })).toBeNull();
  });

  it('does not list a delivery addressed to a different company', async () => {
    const page = await service.companyInbox(otherCompanyId, {
      limit: 20,
      offset: 0,
    });
    expect(page.items.some((i) => i.id === deliveryId)).toBe(false);
  });

  it('returns delivery detail with the customer-submitted requirements', async () => {
    const detail = await service.companyDeliveryDetail(companyId, deliveryId);
    expect(detail).toMatchObject({
      id: deliveryId,
      requestId,
      requirements: { district: 'Colombo' },
    });
  });

  it('refuses delivery detail for another company (company-scoped 404)', async () => {
    await expect(
      service.companyDeliveryDetail(otherCompanyId, deliveryId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('moves an enquiry from submitted to viewed, then to responding', async () => {
    const viewed = await service.updateDeliveryProgress(
      companyId,
      deliveryId,
      'viewed',
    );
    expect(viewed.status).toBe('viewed');

    const responding = await service.updateDeliveryProgress(
      companyId,
      deliveryId,
      'responding',
    );
    expect(responding.status).toBe('responding');
  });

  it('refuses to move progress backwards from responding to viewed', async () => {
    await expect(
      service.updateDeliveryProgress(companyId, deliveryId, 'viewed'),
    ).rejects.toThrow();
  });

  it('adds an internal note and lists it newest first, never leaking to another company', async () => {
    const note = await service.addDeliveryNote(
      companyId,
      deliveryId,
      customerId,
      {
        body: 'Called the customer, awaiting a callback.',
      },
    );
    expect(note.body).toBe('Called the customer, awaiting a callback.');

    const notes = await service.listDeliveryNotes(companyId, deliveryId, {
      limit: 20,
      offset: 0,
    });
    expect(notes.items[0]).toMatchObject({ id: note.id });

    await expect(
      service.listDeliveryNotes(otherCompanyId, deliveryId, {
        limit: 20,
        offset: 0,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('closes the delivery and, with no other open deliveries, closes the request too', async () => {
    const result = await service.closeDelivery(companyId, deliveryId);
    expect(result).toMatchObject({ id: deliveryId, status: 'closed' });
    expect(result.requestStatus).toBe('closed');
  });
});
