import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DatabaseModule } from '../database/database.module.js';
import { companies, inverters, panels, products } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { CompanyProductsService } from './company-products.service.js';

/**
 * Covers the gap this session fixed: the company-products API previously
 * never returned panel/inverter specs after creation (toView() only
 * returned common fields). Also covers the new getOwnProduct() read used by
 * the frontend's edit page.
 */
describe('CompanyProductsService', () => {
  let moduleRef: TestingModule;
  let service: CompanyProductsService;
  let db: NodePgDatabase<typeof schema>;

  const companyId = randomUUID();
  const unapprovedCompanyId = randomUUID();
  const otherCompanyId = randomUUID();
  let panelId: string;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyProductsService],
    }).compile();
    service = moduleRef.get(CompanyProductsService);
    db = moduleRef.get(getDrizzleToken());

    await db.insert(companies).values([
      { id: companyId, name: 'Products Test Co', publicationStatus: 'approved' },
      { id: unapprovedCompanyId, name: 'Pending Co', publicationStatus: 'pending' },
      { id: otherCompanyId, name: 'Other Co', publicationStatus: 'approved' },
    ]);
  });

  afterAll(async () => {
    const rows = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.ownerCompanyId, companyId));
    const ids = rows.map((r) => r.id);
    if (ids.length) {
      await db.delete(panels).where(eq(panels.productId, ids[0]!));
      await db.delete(inverters).where(eq(inverters.productId, ids[0]!));
    }
    await db.delete(products).where(eq(products.ownerCompanyId, companyId));
    await db.delete(companies).where(eq(companies.id, companyId));
    await db.delete(companies).where(eq(companies.id, unapprovedCompanyId));
    await db.delete(companies).where(eq(companies.id, otherCompanyId));
    await moduleRef.close();
  });

  it('refuses to create a product for an unapproved company', async () => {
    await expect(
      service.createProduct(unapprovedCompanyId, {
        kind: 'panel',
        brand: 'Acme',
        model: 'P1',
        isDemoPrice: false,
        panel: { wattageW: '450.000' },
      } as never),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates a panel and returns its specs in the same response', async () => {
    const created = await service.createProduct(companyId, {
      kind: 'panel',
      brand: 'Acme',
      model: 'P1',
      isDemoPrice: false,
      indicativePrice: '85000.00',
      currency: 'LKR',
      panel: { wattageW: '450.000', cellType: 'Monocrystalline' },
    } as never);
    expect(created).toMatchObject({
      brand: 'Acme',
      model: 'P1',
      panel: { wattageW: '450.000', cellType: 'Monocrystalline' },
      inverter: null,
      media: [],
    });
    expect(created.panel).not.toHaveProperty('productId');
    panelId = created.id;
  });

  it('returns the specs again via list, not just on create', async () => {
    const page = await service.listOwnProducts(companyId, { limit: 20, offset: 0 });
    const entry = page.items.find((p) => p.id === panelId);
    expect(entry).toMatchObject({ panel: { wattageW: '450.000' } });
  });

  it('returns the specs via getOwnProduct', async () => {
    const product = await service.getOwnProduct(companyId, panelId);
    expect(product).toMatchObject({ panel: { wattageW: '450.000' } });
  });

  it('refuses getOwnProduct for a product owned by another company', async () => {
    await expect(
      service.getOwnProduct(otherCompanyId, panelId),
    ).rejects.toThrow(NotFoundException);
  });

  it('updates a common field without touching specs', async () => {
    const updated = await service.updateProduct(companyId, panelId, {
      indicativePrice: '90000.00',
    } as never);
    expect(updated).toMatchObject({
      indicativePrice: '90000.00',
      panel: { wattageW: '450.000' },
    });
  });

  it('archives a product', async () => {
    const archived = await service.archiveProduct(companyId, panelId);
    expect(archived.isArchived).toBe(true);
  });
});
