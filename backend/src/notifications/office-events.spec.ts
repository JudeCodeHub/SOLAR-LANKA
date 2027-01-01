import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  companyMemberships,
  emailDeliveries,
  notificationPreferences,
  notifications,
  outboxEvents,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { processWorkflowEvent } from '../workflows/workflow-notifications.service.js';
import { NotificationsService } from './notifications.service.js';
import { officeEvent, type OfficeEvent } from './office-events.js';

describe('Office emails', () => {
  let moduleRef: TestingModule;
  let db: NodePgDatabase<typeof schema>;
  let preferences: NotificationsService;

  const companyId = randomUUID();
  const admin = randomUUID();
  const technician = randomUUID();
  const people = [admin, technician];
  const keys: string[] = [];
  const sent: string[] = [];
  const mailer = {
    sender: {
      send: async (mail: { subject: string }) => {
        sent.push(mail.subject);
      },
    },
    directory: { addressFor: async (id: string) => `${id}@example.test` },
  };

  async function raise(type: OfficeEvent) {
    const key = randomUUID();
    keys.push(`${type}:${key}`);
    await officeEvent(db, {
      type,
      companyId,
      aggregateId: randomUUID(),
      actorId: randomUUID(),
      key,
    });
    await processWorkflowEvent(db, `${type}:${key}`, { mailer });
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [NotificationsService],
    }).compile();
    db = moduleRef.get(getDrizzleToken());
    preferences = moduleRef.get(NotificationsService);
    await db.insert(companies).values({ id: companyId, name: 'Email Co' });
    await db
      .insert(appUsers)
      .values(people.map((id) => ({ id, clerkSubject: `test-mail-${id}` })));
    await db.insert(companyMemberships).values([
      { id: randomUUID(), companyId, userId: admin, role: 'company_admin' },
      { id: randomUUID(), companyId, userId: technician, role: 'technician' },
    ]);
  });

  afterAll(async () => {
    await db
      .delete(emailDeliveries)
      .where(inArray(emailDeliveries.recipientId, people));
    await db
      .delete(notifications)
      .where(inArray(notifications.recipientId, people));
    await db
      .delete(notificationPreferences)
      .where(inArray(notificationPreferences.userId, people));
    await db.delete(outboxEvents).where(inArray(outboxEvents.eventKey, keys));
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, companyId));
    await db.delete(appUsers).where(inArray(appUsers.id, people));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  it('emails the office, not technicians, and records what was sent', async () => {
    await raise('request.submitted');
    expect(sent).toEqual(['New quotation request']);
    const history = await preferences.sentEmails(admin);
    expect(history.map((item) => item.kind)).toEqual(['request.submitted']);
    expect(await preferences.sentEmails(technician)).toEqual([]);
  });

  it('keeps new-message emails off until they are switched on', async () => {
    sent.length = 0;
    await raise('message.received');
    expect(sent).toEqual([]);
    await preferences.savePreferences(admin, {
      remindersEnabled: true,
      emailEnabled: true,
      mutedKinds: ['request.submitted'],
    });
    await raise('message.received');
    await raise('request.submitted');
    expect(sent).toEqual(['New message']);
  });
});
