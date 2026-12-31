import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  companyMemberships,
  products,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type { AppUser } from '../auth/users.service.js';
import { AssetCategory } from '../common/media-policy.js';
import { authorizeUpload } from './authorize-upload.js';

/**
 * Covers the authorization gap this session fixed: company staff (not just
 * platform_admin) managing their own company's products must be able to
 * upload that product's image/datasheet, matching the "companies post their
 * own listings" model in docs/MULTI_APP_PLAN.md.
 */
describe('authorizeUpload (product media)', () => {
  let moduleRef: TestingModule;
  let db: NodePgDatabase<typeof schema>;

  const ownerCompanyId = randomUUID();
  const otherCompanyId = randomUUID();
  const productId = randomUUID();
  const archivedProductId = randomUUID();

  function user(overrides: Partial<AppUser>): AppUser {
    return {
      id: randomUUID(),
      clerkSubject: `test-${randomUUID()}`,
      createdAt: new Date().toISOString(),
      role: 'customer',
      isSuspended: false,
      providerState: 'active',
      providerEventTimestamp: Date.now(),
      ...overrides,
    } as AppUser;
  }

  async function membership(
    companyId: string,
    role: string,
    status = 'active',
  ) {
    const u = user({ role: 'customer' });
    await db.insert(appUsers).values(u);
    await db.insert(companyMemberships).values({
      id: randomUUID(),
      userId: u.id,
      companyId,
      role,
      status,
    });
    return u;
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [],
    }).compile();
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values([
      { id: ownerCompanyId, name: 'Media Owner Co' },
      { id: otherCompanyId, name: 'Media Other Co' },
    ]);
    await db.insert(products).values([
      {
        id: productId,
        ownerCompanyId,
        kind: 'panel',
        brand: 'Acme',
        model: 'A1',
      },
      {
        id: archivedProductId,
        ownerCompanyId,
        kind: 'panel',
        brand: 'Acme',
        model: 'A2',
        isArchived: true,
      },
    ]);
  });

  afterAll(async () => {
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, ownerCompanyId));
    await db
      .delete(companyMemberships)
      .where(eq(companyMemberships.companyId, otherCompanyId));
    await db
      .delete(products)
      .where(eq(products.ownerCompanyId, ownerCompanyId));
    await db.delete(companies).where(eq(companies.id, ownerCompanyId));
    await db.delete(companies).where(eq(companies.id, otherCompanyId));
    await moduleRef.close();
  });

  it('allows a platform_admin regardless of membership', async () => {
    const admin = user({ role: 'platform_admin' });
    await db.insert(appUsers).values(admin);
    const policy = await authorizeUpload(
      db,
      admin,
      AssetCategory.PRODUCT_IMAGE,
      productId,
    );
    expect(policy.parentKind).toBe('product');
  });

  it("allows an active company_admin of the product's owning company", async () => {
    const admin = await membership(ownerCompanyId, 'company_admin');
    await expect(
      authorizeUpload(db, admin, AssetCategory.PRODUCT_IMAGE, productId),
    ).resolves.toMatchObject({ parentKind: 'product' });
  });

  it("allows an active sales member of the product's owning company", async () => {
    const sales = await membership(ownerCompanyId, 'sales');
    await expect(
      authorizeUpload(db, sales, AssetCategory.PRODUCT_DATASHEET, productId),
    ).resolves.toMatchObject({ parentKind: 'product' });
  });

  it('refuses a technician of the owning company', async () => {
    const tech = await membership(ownerCompanyId, 'technician');
    await expect(
      authorizeUpload(db, tech, AssetCategory.PRODUCT_IMAGE, productId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuses a company_admin of a different company', async () => {
    const outsider = await membership(otherCompanyId, 'company_admin');
    await expect(
      authorizeUpload(db, outsider, AssetCategory.PRODUCT_IMAGE, productId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuses for an archived product', async () => {
    const admin = await membership(ownerCompanyId, 'company_admin');
    await expect(
      authorizeUpload(
        db,
        admin,
        AssetCategory.PRODUCT_IMAGE,
        archivedProductId,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
