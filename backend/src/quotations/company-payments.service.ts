import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import {
  installations,
  quotationPayments,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisits,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { Decimal } from '../estimator/decimal.js';
import type { PaymentCreate } from './payment.schemas.js';

type Tx = NodePgDatabase<typeof schema>;

/** What a payment is for. */
export type Bill = { quotationId: string } | { visitId: string };

/**
 * Records money a company has received for an accepted quotation or a charged
 * repair. Nothing is collected here: the customer pays the company directly.
 */
@Injectable()
export class CompanyPaymentsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list(companyId: string, bill: Bill) {
    const found = await this.find(this.db, companyId, bill);
    return this.paymentsOf(this.db, found);
  }

  async record(companyId: string, bill: Bill, body: PaymentCreate) {
    return this.db.transaction(async (tx) => {
      // Locked, so two payments cannot both fit into the same remaining amount.
      const found = await this.find(tx, companyId, bill, true);
      const paid = (await this.paymentsOf(tx, found)).reduce(
        (sum, payment) => sum.add(payment.amount),
        new Decimal(0),
      );
      if (paid.add(body.amount).gt(found.total!)) {
        throw new BusinessConflict('The payment is more than the amount due.');
      }
      const id = randomUUID();
      await tx.insert(quotationPayments).values({
        id,
        revisionId: found.revisionId,
        visitId: found.visitId,
        amount: body.amount.toFixed(2),
        paidOn: body.paidOn,
        method: body.method,
        reference: body.reference || null,
      });
      return { id };
    });
  }

  /** For a payment entered by mistake. */
  async remove(companyId: string, bill: Bill, paymentId: string) {
    const found = await this.find(this.db, companyId, bill);
    const removed = await this.db
      .delete(quotationPayments)
      .where(and(eq(quotationPayments.id, paymentId), this.belongsTo(found)))
      .returning({ id: quotationPayments.id });
    if (removed.length === 0) throw new NotFoundException();
  }

  private belongsTo(found: Found) {
    return found.revisionId
      ? eq(quotationPayments.revisionId, found.revisionId)
      : eq(quotationPayments.visitId, found.visitId!);
  }

  private paymentsOf(db: Tx, found: Found) {
    return db
      .select({
        id: quotationPayments.id,
        amount: quotationPayments.amount,
        paidOn: quotationPayments.paidOn,
        method: quotationPayments.method,
        reference: quotationPayments.reference,
      })
      .from(quotationPayments)
      .where(this.belongsTo(found))
      .orderBy(asc(quotationPayments.paidOn), asc(quotationPayments.createdAt));
  }

  /** The company's bill and its total, or nothing is found. */
  private async find(
    db: Tx,
    companyId: string,
    bill: Bill,
    lock = false,
  ): Promise<Found> {
    if ('visitId' in bill) {
      const query = db
        .select({ total: siteVisits.charge })
        .from(siteVisits)
        .innerJoin(
          installations,
          eq(installations.id, siteVisits.installationId),
        )
        .innerJoin(
          quotationRevisions,
          eq(quotationRevisions.id, installations.acceptedRevisionId),
        )
        .innerJoin(
          quotations,
          eq(quotations.id, quotationRevisions.quotationId),
        )
        .innerJoin(
          requestDeliveries,
          eq(requestDeliveries.id, quotations.deliveryId),
        )
        .where(
          and(
            eq(siteVisits.id, bill.visitId),
            eq(requestDeliveries.companyId, companyId),
            isNotNull(siteVisits.charge),
          ),
        );
      const [visit] = await (lock
        ? query.for('update', { of: siteVisits })
        : query);
      if (!visit) throw new NotFoundException();
      return { total: visit.total, revisionId: null, visitId: bill.visitId };
    }
    const query = db
      .select({ id: quotationRevisions.id, total: quotationRevisions.total })
      .from(quotationRevisions)
      .innerJoin(quotations, eq(quotations.id, quotationRevisions.quotationId))
      .innerJoin(
        requestDeliveries,
        eq(requestDeliveries.id, quotations.deliveryId),
      )
      .where(
        and(
          eq(quotations.id, bill.quotationId),
          eq(requestDeliveries.companyId, companyId),
          eq(quotationRevisions.status, 'accepted'),
        ),
      );
    const [revision] = await (lock
      ? query.for('update', { of: quotationRevisions })
      : query);
    if (!revision) throw new NotFoundException();
    return { total: revision.total, revisionId: revision.id, visitId: null };
  }
}

type Found = {
  total: string | null;
  revisionId: string | null;
  visitId: string | null;
};
