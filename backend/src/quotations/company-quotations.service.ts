import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, max } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import {
  quotationLineItems,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { lockedActiveDelivery, scopedDelivery } from './delivery-access.js';
import { canStartRevision, QuotationState } from './quotation-states.js';
import { revisionView } from './quotation-views.js';

type Tx = NodePgDatabase<typeof schema>;
type Quotation = typeof quotations.$inferSelect;

async function scopedQuotation(
  tx: Tx,
  quotationId: string,
  deliveryId: string,
): Promise<Quotation> {
  const [quotation] = await tx
    .select()
    .from(quotations)
    .where(
      and(
        eq(quotations.id, quotationId),
        eq(quotations.deliveryId, deliveryId),
      ),
    );
  if (!quotation) throw new NotFoundException();
  return quotation;
}

/** Ported from the FastAPI backend's `app/api/routes/company_quotations.py`. */
@Injectable()
export class CompanyQuotationsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /**
   * Flat list of every quotation across the company's enquiries, each with
   * its latest revision summary — backs the standalone Offers list page
   * (there's no per-enquiry context there, unlike the inbox detail view).
   */
  async companyQuotationsList(
    companyId: string,
    pagination: PaginationParams,
  ) {
    const scope = eq(requestDeliveries.companyId, companyId);
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(quotations)
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .where(scope);
    const rows = await this.db
      .select()
      .from(quotations)
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .innerJoin(
        quotationRequests,
        eq(requestDeliveries.requestId, quotationRequests.id),
      )
      .where(scope)
      .orderBy(desc(quotations.createdAt), desc(quotations.id))
      .limit(pagination.limit)
      .offset(pagination.offset);

    const items = await Promise.all(
      rows.map(async (row) => {
        const [latest] = await this.db
          .select()
          .from(quotationRevisions)
          .where(eq(quotationRevisions.quotationId, row.quotations.id))
          .orderBy(desc(quotationRevisions.revisionNumber))
          .limit(1);
        return {
          quotationId: row.quotations.id,
          deliveryId: row.request_deliveries.id,
          deliveryStatus: row.request_deliveries.status,
          district: (row.quotation_requests.requirements as { district: string })
            .district,
          revisionNumber: latest?.revisionNumber ?? null,
          status: latest?.status ?? null,
          total: latest?.total ?? null,
          currency: latest?.currency ?? null,
          sentAt: latest?.sentAt ?? null,
          validUntil: latest?.validUntil ?? null,
          createdAt: row.quotations.createdAt,
        };
      }),
    );
    return pageResponse(pagination, total, items);
  }

  async companyRevisionHistory(
    companyId: string,
    deliveryId: string,
    quotationId: string,
    pagination: PaginationParams,
  ) {
    await scopedDelivery(this.db, deliveryId, companyId);
    const quotation = await scopedQuotation(this.db, quotationId, deliveryId);
    const scope = eq(quotationRevisions.quotationId, quotation.id);
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(quotationRevisions)
      .where(scope);
    const revisions = await this.db
      .select()
      .from(quotationRevisions)
      .where(scope)
      .orderBy(desc(quotationRevisions.revisionNumber))
      .limit(pagination.limit)
      .offset(pagination.offset);
    const items = await Promise.all(
      revisions.map((revision) => revisionView(this.db, revision)),
    );
    return pageResponse(pagination, total, items);
  }

  async companyRevisionDetail(
    companyId: string,
    deliveryId: string,
    quotationId: string,
    revisionId: string,
  ) {
    await scopedDelivery(this.db, deliveryId, companyId);
    const quotation = await scopedQuotation(this.db, quotationId, deliveryId);
    const [revision] = await this.db
      .select()
      .from(quotationRevisions)
      .where(
        and(
          eq(quotationRevisions.id, revisionId),
          eq(quotationRevisions.quotationId, quotation.id),
        ),
      );
    if (!revision) throw new NotFoundException();
    return revisionView(this.db, revision);
  }

  async startQuotationRevision(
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
      const quotation = await scopedQuotation(tx, quotationId, delivery.id);

      const [current] = await tx
        .select()
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.quotationId, quotation.id),
            eq(quotationRevisions.status, 'sent'),
          ),
        )
        .for('update');
      const [draftExisting] = await tx
        .select({ id: quotationRevisions.id })
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.quotationId, quotation.id),
            eq(quotationRevisions.status, 'draft'),
          ),
        );
      const draftExists = !!draftExisting;
      const [latest] = await tx
        .select()
        .from(quotationRevisions)
        .where(eq(quotationRevisions.quotationId, quotation.id))
        .orderBy(desc(quotationRevisions.revisionNumber))
        .limit(1)
        .for('update');

      if (draftExists || !latest) {
        throw new ConflictException(
          'A draft already exists or no revision can be restarted.',
        );
      }
      if (!current) {
        if (latest.status !== 'withdrawn' || latest.sentAt !== null) {
          throw new ConflictException(
            'A withdrawn sent offer cannot be restarted.',
          );
        }
      } else if (
        !current.validUntil ||
        !canStartRevision({
          current: current.status as QuotationState,
          validUntil: new Date(current.validUntil),
          now: new Date(),
          requestActive: true,
          deliveryActive: true,
          draftExists: false,
        })
      ) {
        throw new ConflictException(
          'Only an active, unexpired sent offer can be revised.',
        );
      }

      const number = latest.revisionNumber + 1;
      const replacementId = randomUUID();
      await tx.insert(quotationRevisions).values(
        current
          ? {
              id: replacementId,
              quotationId: quotation.id,
              requestId: delivery.requestId,
              revisionNumber: number,
              status: 'draft',
              currency: current.currency,
              discountKind: current.discountKind,
              discountValue: current.discountValue,
              taxRatePercent: current.taxRatePercent,
              capacityKwp: current.capacityKwp,
              warrantyTerms: current.warrantyTerms,
              exclusions: current.exclusions,
              validityDays: current.validityDays,
              notes: current.notes,
              subtotal: current.subtotal,
              discount: current.discount,
              tax: current.tax,
              total: current.total,
            }
          : {
              id: replacementId,
              quotationId: quotation.id,
              requestId: delivery.requestId,
              revisionNumber: number,
              status: 'draft',
              currency: 'LKR',
            },
      );
      const previousLines = current
        ? await tx
            .select()
            .from(quotationLineItems)
            .where(eq(quotationLineItems.revisionId, current.id))
            .orderBy(asc(quotationLineItems.position))
        : [];
      if (previousLines.length > 0) {
        await tx.insert(quotationLineItems).values(
          previousLines.map((line) => ({
            id: randomUUID(),
            revisionId: replacementId,
            position: line.position,
            kind: line.kind,
            productId: line.productId,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            lineTotal: line.lineTotal,
          })),
        );
      }
      return {
        id: quotation.id,
        deliveryId: delivery.id,
        revisionId: replacementId,
        revisionNumber: number,
        status: 'draft',
      };
    });
  }

  async withdrawQuotationRevision(
    companyId: string,
    deliveryId: string,
    quotationId: string,
    revisionId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { delivery } = await lockedActiveDelivery(
        tx,
        deliveryId,
        companyId,
      );
      const quotation = await scopedQuotation(tx, quotationId, delivery.id);
      const [revision] = await tx
        .select()
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.id, revisionId),
            eq(quotationRevisions.quotationId, quotation.id),
          ),
        )
        .for('update');
      if (!revision) throw new NotFoundException();
      const [draftExisting] = await tx
        .select({ id: quotationRevisions.id })
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.quotationId, quotation.id),
            eq(quotationRevisions.status, 'draft'),
          ),
        );
      const draftExists = !!draftExisting;

      if (revision.status === 'draft') {
        const [{ value: latestNumber }] = await tx
          .select({ value: max(quotationRevisions.revisionNumber) })
          .from(quotationRevisions)
          .where(eq(quotationRevisions.quotationId, quotation.id));
        if (revision.revisionNumber !== latestNumber) {
          throw new ConflictException(
            'Only the current draft can be withdrawn.',
          );
        }
      } else if (revision.status === 'sent') {
        if (
          draftExists ||
          !revision.validUntil ||
          new Date() >= new Date(revision.validUntil)
        ) {
          throw new ConflictException(
            'Only an active sent offer without a draft can be withdrawn.',
          );
        }
      } else {
        throw new ConflictException(
          'Only a draft or active sent offer can be withdrawn.',
        );
      }
      await tx
        .update(quotationRevisions)
        .set({ status: 'withdrawn' })
        .where(eq(quotationRevisions.id, revision.id));
      return revisionView(tx, { ...revision, status: 'withdrawn' });
    });
  }
}
