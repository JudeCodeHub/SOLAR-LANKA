import { randomUUID } from 'node:crypto';

import { ConfigModule } from '@nestjs/config';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { DatabaseModule } from '../database/database.module.js';
import {
  appUsers,
  companies,
  favourites,
  inverters,
  mediaAssets,
  panels,
  products,
} from '../db/schema/index.js';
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
  const userId = randomUUID();

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [CompanyProductsService],
    }).compile();
    service = moduleRef.get(CompanyProductsService);
    db = moduleRef.get(getDrizzleToken());

    await db
      .insert(appUsers)
      .values({ id: userId, clerkSubject: `test-products-${userId}` });
    await db.insert(companies).values([
      {
        id: companyId,
        name: 'Products Test Co',
        publicationStatus: 'approved',
      },
      {
        id: unapprovedCompanyId,
        name: 'Pending Co',
        publicationStatus: 'pending',
      },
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
    await db.delete(mediaAssets).where(eq(mediaAssets.ownerUserId, userId));
    await db.delete(appUsers).where(eq(appUsers.id, userId));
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
    const page = await service.listOwnProducts(companyId, {
      limit: 20,
      offset: 0,
    });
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

  it('corrects specifications after the product was saved', async () => {
    const updated = await service.updateProduct(companyId, panelId, {
      panel: { wattageW: '460.000', cellType: null },
    } as never);
    expect(updated).toMatchObject({
      panel: { wattageW: '460.000', cellType: null },
    });
  });

  it('refuses inverter specifications for a panel', async () => {
    await expect(
      service.updateProduct(companyId, panelId, {
        inverter: { capacityKw: '5.000' },
      } as never),
    ).rejects.toMatchObject({
      issues: [{ message: 'Inverter specifications do not apply to a panel.' }],
    });
  });

  it('forgets a photo that was removed, including its upload record', async () => {
    const photo = (name: string) => ({
      id: randomUUID(),
      provider: 'imagekit',
      providerFileId: randomUUID(),
      ownerUserId: userId,
      category: 'product_image',
      parentKind: 'product',
      parentId: panelId,
      visibility: 'public',
      publicUrl: `https://ik.example.test/${name}.jpg?updatedAt=1`,
    });
    await db.insert(mediaAssets).values([photo('kept'), photo('removed')]);

    const updated = await service.updateProduct(companyId, panelId, {
      // Older links were stored without the version the image service appends.
      imageUrls: ['https://ik.example.test/kept.jpg'],
    } as never);

    expect(updated.media.map((m) => m.url)).toEqual([
      'https://ik.example.test/kept.jpg?updatedAt=1',
    ]);
  });

  const listed = (model: string) =>
    service.createProduct(companyId, {
      kind: 'panel',
      brand: 'Acme',
      model,
      isDemoPrice: false,
      panel: { wattageW: '450.000' },
    } as never);

  it('deletes a product that nothing refers to', async () => {
    const { id } = await listed('Unused');
    await service.deleteProduct(companyId, id);
    await expect(service.getOwnProduct(companyId, id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('keeps a product that is in use, with its specifications', async () => {
    const { id } = await listed('Saved by a customer');
    await db.insert(favourites).values({ userId, productId: id });

    await expect(service.deleteProduct(companyId, id)).rejects.toThrow(
      BusinessConflict,
    );
    expect(await service.getOwnProduct(companyId, id)).toMatchObject({
      panel: { wattageW: '450.000' },
    });

    await db.delete(favourites).where(eq(favourites.productId, id));
    await service.deleteProduct(companyId, id);
  });

  it("refuses to delete another company's product", async () => {
    await expect(
      service.deleteProduct(otherCompanyId, panelId),
    ).rejects.toThrow(NotFoundException);
  });

  it('archives a product', async () => {
    const archived = await service.archiveProduct(companyId, panelId);
    expect(archived.isArchived).toBe(true);
  });
});
