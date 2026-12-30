import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import {
  quotationPayments,
  quotationRevisions,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { Decimal } from '../estimator/decimal.js';
import type { PaymentCreate } from './payment.schemas.js';

type Tx = NodePgDatabase<typeof schema>;

/**
 * Records money a company has received against an accepted quotation. Nothing
 * is collected here: the customer pays the company directly.
 */
@Injectable()
export class CompanyPaymentsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list(companyId: string, quotationId: string) {
    const revision = await this.acceptedRevision(
      this.db,
      companyId,
      quotationId,
    );
    return this.paymentsOf(this.db, revision.id);
  }

  async record(companyId: string, quotationId: string, body: PaymentCreate) {
    return this.db.transaction(async (tx) => {
      // Locked, so two payments cannot both fit into the same remaining amount.
      const revision = await this.acceptedRevision(
        tx,
        companyId,
        quotationId,
        true,
      );
      const paid = (await this.paymentsOf(tx, revision.id)).reduce(
        (sum, payment) => sum.add(payment.amount),
        new Decimal(0),
      );
      if (paid.add(body.amount).gt(revision.total!)) {
        throw new BusinessConflict('The payment is more than the amount due.');
      }
      const id = randomUUID();
      await tx.insert(quotationPayments).values({
        id,
        revisionId: revision.id,
        amount: body.amount.toFixed(2),
        paidOn: body.paidOn,
        method: body.method,
        reference: body.reference || null,
      });
      return { id };
    });
  }

  /** For a payment entered by mistake. */
  async remove(companyId: string, quotationId: string, paymentId: string) {
    const revision = await this.acceptedRevision(
      this.db,
      companyId,
      quotationId,
    );
    const removed = await this.db
      .delete(quotationPayments)
      .where(
        and(
          eq(quotationPayments.id, paymentId),
          eq(quotationPayments.revisionId, revision.id),
        ),
      )
      .returning({ id: quotationPayments.id });
    if (removed.length === 0) throw new NotFoundException();
  }

  private paymentsOf(db: Tx, revisionId: string) {
    return db
      .select({
        id: quotationPayments.id,
        amount: quotationPayments.amount,
        paidOn: quotationPayments.paidOn,
        method: quotationPayments.method,
        reference: quotationPayments.reference,
      })
      .from(quotationPayments)
      .where(eq(quotationPayments.revisionId, revisionId))
      .orderBy(asc(quotationPayments.paidOn), asc(quotationPayments.createdAt));
  }

  private async acceptedRevision(
    db: Tx,
    companyId: string,
    quotationId: string,
    lock = false,
  ) {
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
          eq(quotations.id, quotationId),
          eq(requestDeliveries.companyId, companyId),
          eq(quotationRevisions.status, 'accepted'),
        ),
      );
    const [revision] = await (lock
      ? query.for('update', { of: quotationRevisions })
      : query);
    if (!revision) throw new NotFoundException();
    return revision;
  }
}
