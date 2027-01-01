import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  auditEvents,
  companies,
  companyReviews,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { MAILER } from '../workflows/workflows.tokens.js';
import { CompanyProfileUpdateSchema } from './companies.schemas.js';
import { CompaniesService } from './companies.service.js';

/** What an edit does to an approval, against the real dev database. */
describe('CompaniesService profile edits', () => {
  let moduleRef: TestingModule;
  let service: CompaniesService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const userId = randomUUID();
  const credential = {
    name: 'BR-1',
    issuer: 'Registrar',
    verificationStatus: 'company_declared' as const,
  };

  const status = async () =>
    (await db.select().from(companies).where(eq(companies.id, companyId)))[0]!
      .publicationStatus;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompaniesService, { provide: MAILER, useValue: {} }],
    }).compile();
    service = moduleRef.get(CompaniesService);
    db = moduleRef.get(getDrizzleToken());
    await db
      .insert(appUsers)
      .values({ id: userId, clerkSubject: `test-${userId}` });
    await db.insert(companies).values({
      id: companyId,
      name: 'Approval Co',
      publicationStatus: 'approved',
      serviceDistricts: ['Kandy'],
      services: ['installation'],
      declaredCredentials: [credential],
    });
  });

  afterAll(async () => {
    await db.delete(auditEvents).where(eq(auditEvents.actorId, userId));
    await db
      .delete(companyReviews)
      .where(eq(companyReviews.companyId, companyId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await db.delete(appUsers).where(eq(appUsers.id, userId));
    await moduleRef.close();
  });

  it('keeps the approval when ordinary details change', async () => {
    await service.editCompanyProfile(companyId, userId, {
      name: 'Approval Co',
      description: 'New text',
      contactPhone: '0770000000',
      declaredCredentials: [credential],
    });
    expect(await status()).toBe('approved');
  });

  it('clears a field sent as null', async () => {
    const updated = await service.editCompanyProfile(
      companyId,
      userId,
      CompanyProfileUpdateSchema.parse({ description: null }),
    );
    expect(updated.description).toBeNull();
    expect(updated.publicationStatus).toBe('approved');
  });

  it('does not allow the name of an approved company to change', async () => {
    await expect(
      service.editCompanyProfile(companyId, userId, { name: 'Another Co' }),
    ).rejects.toThrow('cannot be changed');
  });

  it('does not allow the credentials of an approved company to change', async () => {
    await expect(
      service.editCompanyProfile(companyId, userId, {
        declaredCredentials: [{ ...credential, issuer: 'Someone else' }],
      }),
    ).rejects.toThrow('cannot be changed');
    expect(await status()).toBe('approved');
  });
});
