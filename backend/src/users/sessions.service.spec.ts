import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import * as schema from '../db/schema/index.js';
import { session, user } from '../db/schema/index.js';
import { SessionsService } from './sessions.service.js';

describe('SessionsService', () => {
  let moduleRef: TestingModule;
  let sessions: SessionsService;
  let db: NodePgDatabase<typeof schema>;

  const mine = randomUUID();
  const theirs = randomUUID();
  const here = { subject: mine, sessionId: randomUUID() };
  const phone = randomUUID();
  const laptop = randomUUID();
  const expired = randomUUID();
  const stranger = randomUUID();

  const row = (id: string, userId: string, expiresIn = 60_000) => ({
    id,
    userId,
    token: randomUUID(),
    userAgent: 'test',
    expiresAt: new Date(Date.now() + expiresIn),
    updatedAt: new Date(),
  });

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [SessionsService],
    }).compile();
    sessions = moduleRef.get(SessionsService);
    db = moduleRef.get(getDrizzleToken());
    await db
      .insert(user)
      .values(
        [mine, theirs].map((id) => ({ id, name: 'Test', email: `${id}@test` })),
      );
    await db
      .insert(session)
      .values([
        row(here.sessionId, mine),
        row(phone, mine),
        row(laptop, mine),
        row(expired, mine, -60_000),
        row(stranger, theirs),
      ]);
  });

  afterAll(async () => {
    // Sessions go with their user.
    await db.delete(user).where(inArray(user.id, [mine, theirs]));
    await moduleRef.close();
  });

  it('lists only live sessions of this person, with no tokens', async () => {
    const list = await sessions.list(here);
    expect(list.map((item) => item.id).sort()).toEqual(
      [here.sessionId, phone, laptop].sort(),
    );
    expect(list.find((item) => item.current)?.id).toBe(here.sessionId);
    expect(list.every((item) => !('token' in item))).toBe(true);
  });

  it("cannot end this session or someone else's", async () => {
    await expect(sessions.revoke(here, here.sessionId)).rejects.toThrow(
      'Device not found.',
    );
    await expect(sessions.revoke(here, stranger)).rejects.toThrow(
      'Device not found.',
    );
  });

  it('ends one device, then all the others', async () => {
    await sessions.revoke(here, phone);
    expect(await sessions.list(here)).toHaveLength(2);
    await sessions.revokeOthers(here);
    expect(await sessions.list(here)).toHaveLength(1);
    const kept = await db
      .select()
      .from(session)
      .where(eq(session.id, stranger));
    expect(kept).toHaveLength(1);
  });
});
