import { describe, expect, it, vi } from 'vitest';

import { CompanyProfileUpdateSchema } from '../companies/companies.schemas.js';
import {
  ProductCreateSchema,
  ProductListingUpdateSchema,
} from '../company-products/company-products.schemas.js';
import { RepairChargeSchema } from '../quotations/payment.schemas.js';
import { DraftTermsInputSchema } from '../quotations/quotation-edit.schemas.js';
import { AllExceptionsFilter } from './filters/all-exceptions.filter.js';

const panel = {
  kind: 'panel',
  brand: 'Jinko',
  model: 'Tiger',
  panel: { wattageW: 550 },
};
const draft = (unitPrice: number) => ({
  lines: [{ kind: 'charge', description: 'Work', quantity: 1, unitPrice }],
});

describe('amount limits', () => {
  it('accepts LKR 1 billion and refuses more for a product price', () => {
    const priced = (indicativePrice: number) =>
      ProductCreateSchema.safeParse({
        ...panel,
        indicativePrice,
        currency: 'LKR',
      }).success;
    expect(priced(1e9)).toBe(true);
    expect(priced(1e9 + 1)).toBe(false);
  });

  it('accepts LKR 1 billion and refuses more for a quotation line', () => {
    expect(DraftTermsInputSchema.safeParse(draft(1e9)).success).toBe(true);
    expect(DraftTermsInputSchema.safeParse(draft(1e9 + 1)).success).toBe(false);
  });

  it('refuses a repair charge above LKR 1 billion', () => {
    expect(RepairChargeSchema.safeParse({ amount: 1e9 + 1 }).success).toBe(
      false,
    );
  });
});

describe('links', () => {
  it.each(['sourceUrl', 'datasheetUrls', 'imageUrls'])(
    'accepts only web addresses in %s',
    (field) => {
      const value = (url: string) => (field === 'sourceUrl' ? url : [url]);
      const ok = (url: string) =>
        ProductListingUpdateSchema.safeParse({ [field]: value(url) }).success;
      expect(ok('https://example.com/a.pdf')).toBe(true);
      expect(ok('javascript:alert(1)')).toBe(false);
      expect(ok('not a url')).toBe(false);
    },
  );

  it('accepts only web addresses as the company website', () => {
    const ok = (website: string) =>
      CompanyProfileUpdateSchema.safeParse({ website }).success;
    expect(ok('https://example.lk')).toBe(true);
    expect(ok('javascript:alert(1)')).toBe(false);
  });
});

describe('values the database cannot hold', () => {
  const answer = (code: string) => {
    const response = {
      status: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const failure = Object.assign(new Error('Failed query'), {
      cause: Object.assign(new Error('db'), { code }),
    });
    new AllExceptionsFilter().catch(failure, {
      switchToHttp: () => ({ getResponse: () => response }),
    } as never);
    return response.status.mock.calls[0]?.[0];
  };

  it('answers a badly formed id as not found', () => {
    expect(answer('22P02')).toBe(404);
  });

  it('answers a number too large as a validation failure', () => {
    expect(answer('22003')).toBe(422);
  });
});
