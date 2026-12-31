import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, isNotNull, max, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import {
  appUsers,
  installationMilestoneEvents,
  installationMilestones,
  installations,
  quotationLineItems,
  quotationPayments,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  user,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { lockedActiveDelivery, scopedDelivery } from './delivery-access.js';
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
   * The quotations customers have accepted. A request holds at most one, and
   * it stays listed after the request is closed.
   */
  async companyQuotationsList(companyId: string, pagination: PaginationParams) {
    const scope = and(
      eq(requestDeliveries.companyId, companyId),
      eq(quotationRevisions.status, 'accepted'),
      isNotNull(quotationRevisions.sentAt),
    );
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(quotationRevisions)
      .innerJoin(quotations, eq(quotations.id, quotationRevisions.quotationId))
      .innerJoin(
        requestDeliveries,
        eq(requestDeliveries.id, quotations.deliveryId),
      )
      .where(scope);
    const rows = await this.db
      .select({
        quotationId: quotations.id,
        deliveryId: requestDeliveries.id,
        requirements: quotationRequests.requirements,
        revisionId: quotationRevisions.id,
        revisionNumber: quotationRevisions.revisionNumber,
        total: quotationRevisions.total,
        advancePercent: quotationRevisions.advancePercent,
        received: sql<string>`(
          select coalesce(sum(${quotationPayments.amount}), 0)::numeric(18,2)
          from ${quotationPayments}
          where ${quotationPayments.revisionId} = ${quotationRevisions.id}
        )`,
        currency: quotationRevisions.currency,
        sentAt: quotationRevisions.sentAt,
        customerId: quotationRequests.customerId,
        customerName: user.name,
        customerImage: user.image,
        acceptedAt: installations.createdAt,
        // True only when there are installation steps and all are completed.
        workFinished: sql<boolean>`(
          select coalesce(bool_and(${installationMilestones.status} = 'completed'), false)
          from ${installationMilestones}
          where ${installationMilestones.installationId} = ${installations.id}
        )`,
        // Calendar days in Sri Lanka since the last step was completed.
        daysOverdue: sql<number | null>`(
          select (now() at time zone 'Asia/Colombo')::date
            - (max(${installationMilestoneEvents.createdAt}) at time zone 'Asia/Colombo')::date
          from ${installationMilestoneEvents}
          inner join ${installationMilestones}
            on ${installationMilestones.id} = ${installationMilestoneEvents.milestoneId}
          where ${installationMilestones.installationId} = ${installations.id}
            and ${installationMilestoneEvents.toStatus} = 'completed'
        )`,
      })
      .from(quotationRevisions)
      .innerJoin(quotations, eq(quotations.id, quotationRevisions.quotationId))
      .innerJoin(
        requestDeliveries,
        eq(requestDeliveries.id, quotations.deliveryId),
      )
      .innerJoin(
        quotationRequests,
        eq(quotationRequests.id, requestDeliveries.requestId),
      )
      .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .leftJoin(
        installations,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .where(scope)
      .orderBy(
        desc(
          sql`coalesce(${installations.createdAt}, ${quotationRevisions.sentAt})`,
        ),
        desc(quotations.id),
      )
      .limit(pagination.limit)
      .offset(pagination.offset);

    return pageResponse(
      pagination,
      total,
      rows.map(({ requirements, ...row }) => ({
        ...row,
        district: (requirements as { district: string }).district,
      })),
    );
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

      // Newest first, so the first match of each kind is the latest one.
      const revisions = await tx
        .select()
        .from(quotationRevisions)
        .where(eq(quotationRevisions.quotationId, quotation.id))
        .orderBy(desc(quotationRevisions.revisionNumber))
        .for('update');
      const latest = revisions[0];
      const lastIssued = revisions.find((r) => r.sentAt !== null);

      if (!latest || revisions.some((r) => r.status === 'draft')) {
        throw new ConflictException(
          'A draft already exists or no revision can be restarted.',
        );
      }
      if (revisions.some((r) => r.status === 'accepted')) {
        throw new ConflictException(
          'The customer has already accepted a quotation.',
        );
      }
      // An issued offer may be replaced while open, after it expires or after
      // it is withdrawn. A draft discarded before issue starts empty again.
      const eligible = lastIssued
        ? ['sent', 'expired', 'withdrawn'].includes(lastIssued.status)
        : latest.status === 'withdrawn';
      if (!eligible) {
        throw new ConflictException('This quotation cannot be restarted.');
      }

      const number = latest.revisionNumber + 1;
      const replacementId = randomUUID();
      await tx.insert(quotationRevisions).values(
        lastIssued
          ? {
              id: replacementId,
              quotationId: quotation.id,
              requestId: delivery.requestId,
              revisionNumber: number,
              status: 'draft',
              currency: lastIssued.currency,
              discountKind: lastIssued.discountKind,
              discountValue: lastIssued.discountValue,
              taxRatePercent: lastIssued.taxRatePercent,
              capacityKwp: lastIssued.capacityKwp,
              warrantyTerms: lastIssued.warrantyTerms,
              exclusions: lastIssued.exclusions,
              validityDays: lastIssued.validityDays,
              notes: lastIssued.notes,
              advancePercent: lastIssued.advancePercent ?? '50',
              subtotal: lastIssued.subtotal,
              discount: lastIssued.discount,
              tax: lastIssued.tax,
              total: lastIssued.total,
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
      const previousLines = lastIssued
        ? await tx
            .select()
            .from(quotationLineItems)
            .where(eq(quotationLineItems.revisionId, lastIssued.id))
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

  /**
   * Removes a new price that was opened but not used, so the issued price is
   * current again. Only ever deletes a draft that follows another revision.
   */
  async discardQuotationDraft(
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
      const [latest, earlier] = await tx
        .select()
        .from(quotationRevisions)
        .where(eq(quotationRevisions.quotationId, quotation.id))
        .orderBy(desc(quotationRevisions.revisionNumber))
        .limit(2)
        .for('update');
      if (latest?.id !== revisionId || latest.status !== 'draft' || !earlier) {
        throw new ConflictException('Only a new price draft can be discarded.');
      }
      await tx
        .delete(quotationLineItems)
        .where(eq(quotationLineItems.revisionId, latest.id));
      await tx
        .delete(quotationRevisions)
        .where(eq(quotationRevisions.id, latest.id));
      return { revisionId: latest.id };
    });
  }
}
