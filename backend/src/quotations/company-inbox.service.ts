import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Decimal } from '../estimator/decimal.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import {
  appUsers,
  companyQuotationDefaults,
  products,
  quotationLineItems,
  quotationRevisions,
  quotations,
  requestDeliveries,
  requestDeliveryNotes,
  quotationRequests,
  user,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type {
  CompanyNoteCreate,
  DraftTermsInput,
} from './quotation-edit.schemas.js';
import { calculateTotals, checkValidityWindow } from './quotation-terms.js';
import { currentQuotationView } from './quotation-views.js';
import { lockedActiveDelivery, scopedDelivery } from './delivery-access.js';
import { publishEvent } from '../workflows/publish.js';
import type {
  RequestDelivery,
  QuotationRequestRow,
} from './delivery-access.js';

/** New requests store `monthlyConsumptionKwh`; rows from the old backend use snake_case. */
export function monthlyUsage(requirements: unknown): number | null {
  const data = requirements as Record<string, unknown>;
  const value = data.monthlyConsumptionKwh ?? data.monthly_consumption_kwh;
  return value === null || value === undefined ? null : Number(value);
}

function inboxItem(
  delivery: RequestDelivery,
  request: QuotationRequestRow,
  customer: { name: string; email: string; image: string | null } | null,
  accepted: boolean,
) {
  const { district, details } = request.requirements as {
    district: string;
    details?: string;
  };
  return {
    id: delivery.id,
    requestId: request.id,
    status: delivery.status,
    accepted,
    createdAt: delivery.createdAt,
    customerName: customer?.name ?? null,
    customerEmail: customer?.email ?? null,
    customerImage: customer?.image ?? null,
    district,
    details: details ?? '',
    monthlyConsumptionKwh: monthlyUsage(request.requirements),
  };
}

/** Ported from the FastAPI backend's `app/api/routes/company_inbox.py`. */
@Injectable()
export class CompanyInboxService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** Which of these deliveries hold a quotation the customer has accepted. */
  private async acceptedDeliveries(deliveryIds: string[]) {
    if (deliveryIds.length === 0) return new Set<string>();
    const rows = await this.db
      .select({ deliveryId: quotations.deliveryId })
      .from(quotationRevisions)
      .innerJoin(quotations, eq(quotations.id, quotationRevisions.quotationId))
      .where(
        and(
          eq(quotationRevisions.status, 'accepted'),
          inArray(quotations.deliveryId, deliveryIds),
        ),
      );
    return new Set(rows.map((row) => row.deliveryId));
  }

  async companyInbox(companyId: string, pagination: PaginationParams) {
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(requestDeliveries)
      .where(eq(requestDeliveries.companyId, companyId));
    const rows = await this.db
      .select()
      .from(requestDeliveries)
      .innerJoin(
        quotationRequests,
        eq(requestDeliveries.requestId, quotationRequests.id),
      )
      .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(eq(requestDeliveries.companyId, companyId))
      .orderBy(desc(requestDeliveries.createdAt), desc(requestDeliveries.id))
      .limit(pagination.limit)
      .offset(pagination.offset);
    const accepted = await this.acceptedDeliveries(
      rows.map((r) => r.request_deliveries.id),
    );
    return pageResponse(
      pagination,
      total,
      rows.map((r) =>
        inboxItem(
          r.request_deliveries,
          r.quotation_requests,
          r.user,
          accepted.has(r.request_deliveries.id),
        ),
      ),
    );
  }

  async companyDeliveryDetail(companyId: string, deliveryId: string) {
    const [row] = await this.db
      .select()
      .from(requestDeliveries)
      .innerJoin(
        quotationRequests,
        eq(requestDeliveries.requestId, quotationRequests.id),
      )
      .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(
        and(
          eq(requestDeliveries.id, deliveryId),
          eq(requestDeliveries.companyId, companyId),
        ),
      );
    if (!row) throw new NotFoundException();
    const { request_deliveries: delivery, quotation_requests: request } = row;
    return {
      ...inboxItem(
        delivery,
        request,
        row.user,
        (await this.acceptedDeliveries([delivery.id])).has(delivery.id),
      ),
      viewedAt: delivery.viewedAt,
      requirements: request.requirements,
    };
  }

  async createQuotationDraft(companyId: string, deliveryId: string) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      const [existing] = await tx
        .select({ id: quotations.id })
        .from(quotations)
        .where(eq(quotations.deliveryId, delivery.id));
      if (existing)
        throw new ConflictException('This delivery already has a quotation.');
      const quotationId = randomUUID();
      await tx
        .insert(quotations)
        .values({ id: quotationId, deliveryId: delivery.id });
      const revisionId = randomUUID();
      const [defaults] = await tx
        .select()
        .from(companyQuotationDefaults)
        .where(eq(companyQuotationDefaults.companyId, companyId));
      await tx.insert(quotationRevisions).values({
        id: revisionId,
        quotationId,
        requestId: delivery.requestId,
        revisionNumber: 1,
        status: 'draft',
        currency: 'LKR',
        warrantyTerms: defaults?.warrantyTerms,
        exclusions: defaults?.exclusions,
      });
      return {
        id: quotationId,
        deliveryId: delivery.id,
        revisionId,
        revisionNumber: 1,
        status: 'draft',
      };
    });
  }

  async currentDeliveryQuotation(companyId: string, deliveryId: string) {
    await scopedDelivery(this.db, deliveryId, companyId);
    const [quotation] = await this.db
      .select()
      .from(quotations)
      .where(eq(quotations.deliveryId, deliveryId));
    if (!quotation) throw new NotFoundException();
    const [revision] = await this.db
      .select()
      .from(quotationRevisions)
      .where(eq(quotationRevisions.quotationId, quotation.id))
      .orderBy(desc(quotationRevisions.revisionNumber))
      .limit(1);
    return currentQuotationView(this.db, quotation, revision!);
  }

  async editQuotationDraft(
    companyId: string,
    deliveryId: string,
    quotationId: string,
    body: DraftTermsInput,
  ) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      const [quotation] = await tx
        .select()
        .from(quotations)
        .where(
          and(
            eq(quotations.id, quotationId),
            eq(quotations.deliveryId, delivery.id),
          ),
        );
      if (!quotation) throw new NotFoundException();
      const [revision] = await tx
        .select()
        .from(quotationRevisions)
        .where(eq(quotationRevisions.quotationId, quotation.id))
        .orderBy(desc(quotationRevisions.revisionNumber))
        .limit(1)
        .for('update');
      if (!revision || revision.status !== 'draft') {
        throw new ConflictException('Only the current draft can be edited.');
      }
      const productIds = [
        ...new Set(
          body.lines.filter((l) => l.productId).map((l) => l.productId!),
        ),
      ];
      if (productIds.length > 0) {
        const found = await tx
          .select()
          .from(products)
          .where(inArray(products.id, productIds));
        if (
          found.length !== productIds.length ||
          found.some((p) => p.isArchived)
        ) {
          throw new UnprocessableEntityException(
            'Equipment must reference active catalogue products.',
          );
        }
      }
      // Totals need at least one line; an empty draft is simply zero.
      const zero = new Decimal(0);
      let totals = {
        subtotal: zero,
        discount: zero,
        tax: zero,
        total: zero,
        lineTotals: [] as readonly Decimal[],
      };
      if (body.lines.length > 0) {
        try {
          totals = calculateTotals(
            body.lines.map((l) => ({
              quantity: l.quantity,
              unitPrice: l.unitPrice,
            })),
            {
              discountKind: body.discountKind,
              discountValue: body.discountValue,
              taxRatePercent: body.taxRatePercent,
            },
          );
        } catch (error) {
          throw new UnprocessableEntityException((error as Error).message);
        }
      }
      await tx
        .update(quotationRevisions)
        .set({
          subtotal: totals.subtotal.toFixed(2),
          discount: totals.discount.toFixed(2),
          tax: totals.tax.toFixed(2),
          total: totals.total.toFixed(2),
          discountKind: body.discountKind,
          discountValue: body.discountValue.toFixed(2),
          taxRatePercent: body.taxRatePercent.toFixed(2),
          capacityKwp:
            body.capacityKwp === null ? null : body.capacityKwp.toFixed(3),
          warrantyTerms: body.warrantyTerms,
          exclusions: body.exclusions,
          validityDays: body.validityDays,
          notes: body.notes,
          advancePercent: body.advancePercent.toFixed(2),
        })
        .where(eq(quotationRevisions.id, revision.id));
      await tx
        .delete(quotationLineItems)
        .where(eq(quotationLineItems.revisionId, revision.id));
      if (body.lines.length > 0) {
        await tx.insert(quotationLineItems).values(
          body.lines.map((line, index) => ({
            id: randomUUID(),
            revisionId: revision.id,
            position: index + 1,
            kind: line.kind,
            productId: line.productId,
            description: line.description,
            quantity: line.quantity.toFixed(3),
            unitPrice: line.unitPrice.toFixed(2),
            lineTotal: totals.lineTotals[index]!.toFixed(2),
          })),
        );
      }
      return {
        quotationId: quotation.id,
        revisionId: revision.id,
        lineCount: body.lines.length,
        subtotal: totals.subtotal.toFixed(2),
        discount: totals.discount.toFixed(2),
        tax: totals.tax.toFixed(2),
        total: totals.total.toFixed(2),
        status: 'draft',
      };
    });
  }

  async sendQuotation(
    companyId: string,
    deliveryId: string,
    quotationId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      const [quotation] = await tx
        .select()
        .from(quotations)
        .where(
          and(
            eq(quotations.id, quotationId),
            eq(quotations.deliveryId, delivery.id),
          ),
        );
      if (!quotation) throw new NotFoundException();
      const [revision] = await tx
        .select()
        .from(quotationRevisions)
        .where(eq(quotationRevisions.quotationId, quotation.id))
        .orderBy(desc(quotationRevisions.revisionNumber))
        .limit(1)
        .for('update');
      if (!revision || revision.status !== 'draft') {
        throw new ConflictException('Only the current draft can be sent.');
      }
      const issued = await tx
        .select()
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.quotationId, quotation.id),
            isNotNull(quotationRevisions.sentAt),
          ),
        )
        .orderBy(desc(quotationRevisions.revisionNumber))
        .for('update');
      const previous = issued[0];
      if (
        issued.some((r) => r.status === 'accepted') ||
        previous?.status === 'declined'
      ) {
        throw new ConflictException(
          'The customer has already responded to this quotation.',
        );
      }
      if (
        revision.capacityKwp === null ||
        !revision.warrantyTerms?.trim() ||
        !revision.exclusions?.trim() ||
        revision.validityDays === null
      ) {
        throw new UnprocessableEntityException(
          'Capacity, warranty, exclusions, and validity are required.',
        );
      }
      const lines = await tx
        .select()
        .from(quotationLineItems)
        .where(eq(quotationLineItems.revisionId, revision.id))
        .orderBy(quotationLineItems.position)
        .for('update');
      if (lines.length === 0) {
        throw new UnprocessableEntityException(
          'A quotation needs at least one line.',
        );
      }
      let totals;
      try {
        totals = calculateTotals(
          lines.map((l) => ({
            quantity: new Decimal(l.quantity),
            unitPrice: new Decimal(l.unitPrice),
          })),
          {
            discountKind: revision.discountKind as 'none' | 'fixed' | 'percent',
            discountValue: new Decimal(revision.discountValue),
            taxRatePercent: new Decimal(revision.taxRatePercent),
          },
        );
      } catch (error) {
        throw new UnprocessableEntityException((error as Error).message);
      }
      const productIds = [
        ...new Set(lines.filter((l) => l.productId).map((l) => l.productId!)),
      ];
      const productRows =
        productIds.length > 0
          ? await tx
              .select()
              .from(products)
              .where(inArray(products.id, productIds))
              .for('update')
          : [];
      const productsById = new Map(productRows.map((p) => [p.id, p]));
      if (
        productsById.size !== productIds.length ||
        productRows.some((p) => p.isArchived)
      ) {
        throw new UnprocessableEntityException(
          'Equipment must reference active catalogue products.',
        );
      }
      for (const [index, line] of lines.entries()) {
        const lineTotal = totals.lineTotals[index]!.toFixed(2);
        const snapshot = line.productId
          ? (() => {
              const product = productsById.get(line.productId!)!;
              return {
                id: product.id,
                kind: product.kind,
                brand: product.brand,
                model: product.model,
              };
            })()
          : null;
        await tx
          .update(quotationLineItems)
          .set({ lineTotal, productSnapshot: snapshot })
          .where(eq(quotationLineItems.id, line.id));
      }
      const sentAt = new Date();
      const validUntil = new Date(
        sentAt.getTime() + revision.validityDays * 24 * 60 * 60 * 1000,
      );
      checkValidityWindow(sentAt, validUntil);
      await tx
        .update(quotationRevisions)
        .set({
          subtotal: totals.subtotal.toFixed(2),
          discount: totals.discount.toFixed(2),
          tax: totals.tax.toFixed(2),
          total: totals.total.toFixed(2),
          sentAt: sentAt.toISOString(),
          validUntil: validUntil.toISOString(),
          status: 'sent',
          advancePercent: revision.advancePercent ?? '50',
        })
        .where(eq(quotationRevisions.id, revision.id));
      // A lapsed offer is recorded as expired; a withdrawn one stays as it is.
      if (previous?.status === 'sent') {
        const lapsed =
          !previous.validUntil || sentAt >= new Date(previous.validUntil);
        await tx
          .update(quotationRevisions)
          .set({ status: lapsed ? 'expired' : 'revised' })
          .where(eq(quotationRevisions.id, previous.id));
      }
      await publishEvent(tx, {
        id: randomUUID(),
        eventKey: `quotation.sent:${revision.id}`,
        eventType: 'quotation.sent',
        aggregateKind: 'quotation_revision',
        aggregateId: revision.id,
        payload: { version: 1, revisionId: revision.id },
      });
      return {
        id: quotation.id,
        revisionId: revision.id,
        revisionNumber: revision.revisionNumber,
        status: 'sent',
        sentAt: sentAt.toISOString(),
        validUntil: validUntil.toISOString(),
        capacityKwp: new Decimal(revision.capacityKwp).toFixed(3),
        warrantyTerms: revision.warrantyTerms,
        exclusions: revision.exclusions,
        notes: revision.notes,
        subtotal: totals.subtotal.toFixed(2),
        discount: totals.discount.toFixed(2),
        tax: totals.tax.toFixed(2),
        total: totals.total.toFixed(2),
        lines: lines.map((line, index) => ({
          position: line.position,
          kind: line.kind,
          productId: line.productId,
          productSnapshot: line.productId
            ? (() => {
                const p = productsById.get(line.productId!)!;
                return {
                  id: p.id,
                  kind: p.kind,
                  brand: p.brand,
                  model: p.model,
                };
              })()
            : null,
          description: line.description,
          quantity: new Decimal(line.quantity).toFixed(3),
          unitPrice: new Decimal(line.unitPrice).toFixed(2),
          lineTotal: totals.lineTotals[index]!.toFixed(2),
        })),
      };
    });
  }

  async closeDelivery(companyId: string, deliveryId: string) {
    return this.db.transaction(async (tx) => {
      const { delivery, request } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      await tx
        .update(requestDeliveries)
        .set({ status: 'closed' })
        .where(eq(requestDeliveries.id, delivery.id));
      const remaining = await tx
        .select({ status: requestDeliveries.status })
        .from(requestDeliveries)
        .where(eq(requestDeliveries.requestId, request.id));
      const stillOpen = remaining.filter((d) => d.status !== 'closed').length;
      let requestStatus = request.status;
      if (stillOpen === 0) {
        requestStatus = 'closed';
        await tx
          .update(quotationRequests)
          .set({ status: 'closed' })
          .where(eq(quotationRequests.id, request.id));
      }
      return { id: delivery.id, status: 'closed', requestStatus };
    });
  }

  async updateDeliveryProgress(
    companyId: string,
    deliveryId: string,
    status: 'viewed' | 'responding',
  ) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      if (delivery.status === status) return { status };
      if (delivery.status === 'responding' && status === 'viewed') {
        throw new ConflictException();
      }
      await tx
        .update(requestDeliveries)
        .set({
          status,
          viewedAt: delivery.viewedAt ?? new Date().toISOString(),
        })
        .where(eq(requestDeliveries.id, delivery.id));
      return { status };
    });
  }

  async listDeliveryNotes(
    companyId: string,
    deliveryId: string,
    pagination: PaginationParams,
  ) {
    await scopedDelivery(this.db, deliveryId, companyId);
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(requestDeliveryNotes)
      .where(eq(requestDeliveryNotes.deliveryId, deliveryId));
    const rows = await this.db
      .select({ note: requestDeliveryNotes, authorName: user.name })
      .from(requestDeliveryNotes)
      .leftJoin(appUsers, eq(appUsers.id, requestDeliveryNotes.authorId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(eq(requestDeliveryNotes.deliveryId, deliveryId))
      .orderBy(
        desc(requestDeliveryNotes.createdAt),
        desc(requestDeliveryNotes.id),
      )
      .limit(pagination.limit)
      .offset(pagination.offset);
    const notes = rows.map(({ note, authorName }) => ({
      ...note,
      authorName,
    }));
    return pageResponse(pagination, total, notes);
  }

  async addDeliveryNote(
    companyId: string,
    deliveryId: string,
    authorId: string,
    body: CompanyNoteCreate,
  ) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      const id = randomUUID();
      await tx.insert(requestDeliveryNotes).values({
        id,
        deliveryId: delivery.id,
        authorId,
        body: body.body,
      });
      const [note] = await tx
        .select()
        .from(requestDeliveryNotes)
        .where(eq(requestDeliveryNotes.id, id));
      return note!;
    });
  }
}
