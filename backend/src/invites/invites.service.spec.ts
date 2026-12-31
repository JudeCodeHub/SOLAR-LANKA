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
  auditEvents,
  companies,
  companyInvites,
  companyMemberships,
  user as userTable,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { InvitesService } from './invites.service.js';

describe('InvitesService', () => {
  let moduleRef: TestingModule;
  let service: InvitesService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const adminId = randomUUID();
  const joinerUserRowId = randomUUID();
  const joinerAppUserId = randomUUID();
  let inviteId: string;
  let code: string;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [InvitesService],
    }).compile();

    service = moduleRef.get(InvitesService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values({ id: companyId, name: 'Invites Co' });
    await db.insert(appUsers).values({
      id: adminId,
      clerkSubject: `test-invite-admin-${adminId}`,
    });
    await db.insert(userTable).values({
      id: joinerUserRowId,
      name: 'Saman Kumara',
      email: `saman-${joinerAppUserId}@example.com`,
    });
    await db.insert(appUsers).values({
      id: joinerAppUserId,
      clerkSubject: joinerUserRowId,
    });
  });

  afterAll(async () => {
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, companyId));
    await db
      .delete(companyInvites)
      .where(eq(companyInvites.companyId, companyId));
    await db.delete(auditEvents).where(eq(auditEvents.companyId, companyId));
    await db.delete(appUsers).where(eq(appUsers.id, adminId));
    await db.delete(appUsers).where(eq(appUsers.id, joinerAppUserId));
    await db.delete(userTable).where(eq(userTable.id, joinerUserRowId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await moduleRef.close();
  });

  it('creates a technician invite code', async () => {
    const invite = await service.createInvite(companyId, adminId);
    expect(invite.code).toMatch(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    inviteId = invite.id;
    code = invite.code;
  });

  it('lists the invite as active', async () => {
    const invites = await service.listInvites(companyId);
    const entry = invites.find((i) => i.id === inviteId);
    expect(entry).toMatchObject({ status: 'active' });
  });

  it('lets a new account accept the invite as a technician', async () => {
    const membership = await service.acceptInvite(joinerAppUserId, code);
    expect(membership).toMatchObject({
      companyId,
      userId: joinerAppUserId,
      role: 'technician',
      status: 'active',
    });
  });

  it('marks the invite used and refuses a second use', async () => {
    const invites = await service.listInvites(companyId);
    expect(invites.find((i) => i.id === inviteId)).toMatchObject({
      status: 'used',
    });
    await expect(service.acceptInvite(joinerAppUserId, code)).rejects.toThrow();
  });

  it('lists members with their name and email resolved', async () => {
    const members = await service.listMembers(companyId);
    const joiner = members.find((m) => m.userId === joinerAppUserId);
    expect(joiner).toMatchObject({
      role: 'technician',
      status: 'active',
      name: 'Saman Kumara',
    });
  });

  it('revokes a still-open invite', async () => {
    const fresh = await service.createInvite(companyId, adminId);
    await service.revokeInvite(companyId, fresh.id, adminId);
    const invites = await service.listInvites(companyId);
    expect(invites.find((i) => i.id === fresh.id)).toMatchObject({
      status: 'revoked',
    });
  });
});
