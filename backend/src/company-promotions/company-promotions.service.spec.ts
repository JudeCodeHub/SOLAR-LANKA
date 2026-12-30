import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  mediaAssets,
  promotions,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { PromotionCreateSchema } from './company-promotions.schemas.js';
import { CompanyPromotionsService } from './company-promotions.service.js';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);
const says = (message: string) => ({ issues: [{ message }] });

/** Exercises CompanyPromotionsService against the real dev database. */
describe('CompanyPromotionsService', () => {
  let moduleRef: TestingModule;
  let service: CompanyPromotionsService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const otherCompanyId = randomUUID();
  const userId = randomUUID();
  const picture = `https://ik.imagekit.io/test/${randomUUID()}.jpg`;
  let promotionId: string;

  const offer = (over: Record<string, unknown> = {}) => ({
    title: 'Year-end 10% off installations',
    description: 'Valid for new bookings only.',
    imageUrl: picture,
    startsAt: null,
    endsAt: at(10),
    ...over,
  });

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyPromotionsService],
    }).compile();

    service = moduleRef.get(CompanyPromotionsService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values([
      { id: companyId, name: 'Promo Test Co' },
      { id: otherCompanyId, name: 'Other Co' },
    ]);
    await db
      .insert(appUsers)
      .values({ id: userId, clerkSubject: `test-promo-${userId}` });
    await db.insert(mediaAssets).values({
      id: randomUUID(),
      provider: 'imagekit',
      providerFileId: randomUUID(),
      ownerUserId: userId,
      category: 'promotion_image',
      parentKind: 'company',
      parentId: companyId,
      visibility: 'public',
      publicUrl: picture,
    });
  });

  afterAll(async () => {
    const ids = [companyId, otherCompanyId];
    await db.delete(promotions).where(inArray(promotions.companyId, ids));
    await db.delete(mediaAssets).where(eq(mediaAssets.ownerUserId, userId));
    await db.delete(appUsers).where(eq(appUsers.id, userId));
    await db.delete(companies).where(inArray(companies.id, ids));
    await moduleRef.close();
  });

  it('requires a picture and an end date in the future', () => {
    const body = {
      title: 'Offer',
      imageUrl: picture,
      endsAt: at(5).toISOString(),
    };
    const accepts = (value: unknown) =>
      PromotionCreateSchema.safeParse(value).success;
    expect(accepts(body)).toBe(true);
    expect(accepts({ ...body, imageUrl: null })).toBe(false);
    expect(accepts({ ...body, endsAt: null })).toBe(false);
    expect(accepts({ ...body, endsAt: at(-1).toISOString() })).toBe(false);
  });

  it('publishes a live offer that starts now', async () => {
    const promotion = await service.createPromotion(companyId, offer());
    expect(promotion).toMatchObject({ status: 'live', isArchived: false });
    expect(promotion.startsAt).not.toBeNull();
    promotionId = promotion.id;
  });

  it('reports scheduled and ended offers', async () => {
    const later = await service.createPromotion(
      companyId,
      offer({ startsAt: at(3) }),
    );
    expect(later.status).toBe('scheduled');
    await db
      .update(promotions)
      .set({ startsAt: at(-9).toISOString(), endsAt: at(-1).toISOString() })
      .where(eq(promotions.id, later.id));
    const page = await service.listOwnPromotions(companyId, {
      limit: 20,
      offset: 0,
    });
    expect(page.items.find((p) => p.id === later.id)?.status).toBe('ended');
  });

  it('refuses a picture the company did not upload', async () => {
    await expect(
      service.createPromotion(otherCompanyId, offer()),
    ).rejects.toMatchObject(says('Upload a picture for this promotion.'));
    await expect(
      service.updatePromotion(companyId, promotionId, {
        imageUrl: 'https://example.com/other.jpg',
      }),
    ).rejects.toMatchObject(says('Upload a picture for this promotion.'));
  });

  it("lists only this company's promotions", async () => {
    const page = await service.listOwnPromotions(otherCompanyId, {
      limit: 20,
      offset: 0,
    });
    expect(page.items).toEqual([]);
  });

  it('refuses to update a promotion owned by another company', async () => {
    await expect(
      service.updatePromotion(otherCompanyId, promotionId, {
        title: 'Hijacked',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updates a field, keeping the picture', async () => {
    const updated = await service.updatePromotion(companyId, promotionId, {
      title: 'Year-end 15% off installations',
    });
    expect(updated).toMatchObject({
      title: 'Year-end 15% off installations',
      imageUrl: picture,
    });
  });

  it('refuses an end date before the start date', async () => {
    await expect(
      service.updatePromotion(companyId, promotionId, { startsAt: at(30) }),
    ).rejects.toMatchObject(says('The end date must be after the start date.'));
  });

  it('archives a promotion', async () => {
    const archived = await service.archivePromotion(companyId, promotionId);
    expect(archived).toMatchObject({ isArchived: true, status: 'archived' });
  });
});
