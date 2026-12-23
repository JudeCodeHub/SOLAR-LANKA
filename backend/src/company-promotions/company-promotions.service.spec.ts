import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import { companies, promotions } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { CompanyPromotionsService } from './company-promotions.service.js';

/** Exercises CompanyPromotionsService against the real dev database. */
describe('CompanyPromotionsService', () => {
  let moduleRef: TestingModule;
  let service: CompanyPromotionsService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const otherCompanyId = randomUUID();
  let promotionId: string;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyPromotionsService],
    }).compile();

    service = moduleRef.get(CompanyPromotionsService);
    db = moduleRef.get(getDrizzleToken());

    await db
      .insert(companies)
      .values([
        { id: companyId, name: 'Promo Test Co' },
        { id: otherCompanyId, name: 'Other Co' },
      ]);
  });

  afterAll(async () => {
    await db
      .delete(promotions)
      .where(eq(promotions.companyId, companyId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await db.delete(companies).where(eq(companies.id, otherCompanyId));
    await moduleRef.close();
  });

  it('creates a promotion live immediately, no review step', async () => {
    const promotion = await service.createPromotion(companyId, {
      title: 'Year-end 10% off installations',
      description: 'Valid for new bookings only.',
      imageUrl: null,
      startsAt: null,
      endsAt: null,
    });
    expect(promotion).toMatchObject({
      title: 'Year-end 10% off installations',
      isArchived: false,
    });
    promotionId = promotion.id;
  });

  it('lists only this company\'s promotions', async () => {
    const page = await service.listOwnPromotions(companyId, { limit: 20, offset: 0 });
    expect(page.items.map((p) => p.id)).toContain(promotionId);

    const otherPage = await service.listOwnPromotions(otherCompanyId, {
      limit: 20,
      offset: 0,
    });
    expect(otherPage.items.map((p) => p.id)).not.toContain(promotionId);
  });

  it('refuses to update a promotion owned by another company', async () => {
    await expect(
      service.updatePromotion(otherCompanyId, promotionId, { title: 'Hijacked' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updates a field', async () => {
    const updated = await service.updatePromotion(companyId, promotionId, {
      title: 'Year-end 15% off installations',
    });
    expect(updated.title).toBe('Year-end 15% off installations');
  });

  it('archives a promotion', async () => {
    const archived = await service.archivePromotion(companyId, promotionId);
    expect(archived.isArchived).toBe(true);
  });
});
