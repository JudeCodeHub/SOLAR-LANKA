import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  notInArray,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Decimal } from '../estimator/decimal.js';
import { SEQUENCE } from '../installations/installation-milestones.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { pgError } from '../common/pg-error.js';
import {
  installationMilestones,
  installations,
  quotationLineItems,
  quotationRevisions,
  quotationRequests,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  AcceptanceRejected,
  acceptRevisionInTransaction,
} from './quotation-acceptance.service.js';
import { AcceptanceFailure } from './quotation-acceptance.js';
import { publishEvent } from '../workflows/publish.js';
import { revisionView } from './quotation-views.js';

type Tx = NodePgDatabase<typeof schema>;
type Quotation = typeof quotations.$inferSelect;

export async function ownedQuotation(
  db: Tx,
  requestId: string,
  quotationId: string,
  customerId: string,
): Promise<Quotation> {
  const [quotation] = await db
    .select({
      id: quotations.id,
      deliveryId: quotations.deliveryId,
      createdAt: quotations.createdAt,
    })
    .from(quotations)
    .innerJoin(
      requestDeliveries,
      eq(quotations.deliveryId, requestDeliveries.id),
    )
    .innerJoin(
      quotationRequests,
      eq(requestDeliveries.requestId, quotationRequests.id),
    )
    .where(
      and(
        eq(quotations.id, quotationId),
        eq(quotationRequests.id, requestId),
        eq(quotationRequests.customerId, customerId),
      ),
    );
  if (!quotation) throw new NotFoundException();
  return quotation;
}

/** Ported from the FastAPI backend's `app/api/routes/customer_quotations.py`. */
@Injectable()
export class CustomerQuotationsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** Every offer on the customer's own request, newest first, expired and declined included. */
  async listRequestOffers(customerId: string, requestId: string) {
    const [request] = await this.db
      .select()
      .from(quotationRequests)
      .where(
        and(
          eq(quotationRequests.id, requestId),
          eq(quotationRequests.customerId, customerId),
        ),
      );
    if (!request) throw new NotFoundException();

    const rows = await this.db
      .select()
      .from(quotations)
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .where(eq(requestDeliveries.requestId, request.id));

    const summaries = [];
    for (const row of rows) {
      const sent = await this.db
        .select()
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.quotationId, row.quotations.id),
            isNotNull(quotationRevisions.sentAt),
          ),
        )
        .orderBy(desc(quotationRevisions.revisionNumber));
      if (sent.length === 0) continue;
      const latest = sent[0]!;
      summaries.push({
        quotationId: row.quotations.id,
        companyId: row.request_deliveries.companyId,
        revisionId: latest.id,
        revisionNumber: latest.revisionNumber,
        status: latest.status,
        sentAt: latest.sentAt,
        validUntil: latest.validUntil,
        total:
          latest.total === null ? null : new Decimal(latest.total).toFixed(2),
        sentRevisionCount: sent.length,
      });
    }
    return summaries.sort((a, b) => (a.sentAt! < b.sentAt! ? 1 : -1));
  }

  async compareCurrentOffers(customerId: string, requestId: string) {
    const [request] = await this.db
      .select()
      .from(quotationRequests)
      .where(
        and(
          eq(quotationRequests.id, requestId),
          eq(quotationRequests.customerId, customerId),
        ),
      );
    if (!request) throw new NotFoundException();
    if (request.status !== 'submitted')
      return { requestId: request.id, offers: [] };

    const now = new Date().toISOString();
    const rows = await this.db
      .select()
      .from(quotations)
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .innerJoin(
        quotationRevisions,
        eq(quotationRevisions.quotationId, quotations.id),
      )
      .where(
        and(
          eq(requestDeliveries.requestId, request.id),
          notInArray(requestDeliveries.status, ['closed', 'cancelled']),
          eq(quotationRevisions.status, 'sent'),
          isNotNull(quotationRevisions.sentAt),
        ),
      )
      .orderBy(
        requestDeliveries.companyId,
        desc(quotationRevisions.revisionNumber),
      );
    const active = rows.filter((r) => r.quotation_revisions.validUntil! > now);

    const revisionIds = active.map((r) => r.quotation_revisions.id);
    const linesByRevision = new Map<
      string,
      (typeof quotationLineItems.$inferSelect)[]
    >(revisionIds.map((id) => [id, []]));
    if (revisionIds.length > 0) {
      const allLines = await this.db
        .select()
        .from(quotationLineItems)
        .where(inArray(quotationLineItems.revisionId, revisionIds))
        .orderBy(asc(quotationLineItems.position));
      for (const line of allLines) {
        linesByRevision.get(line.revisionId)?.push(line);
      }
    }

    const offers = active.map((row) => {
      const revision = row.quotation_revisions;
      const delivery = row.request_deliveries;
      const quotation = row.quotations;
      const lines = linesByRevision.get(revision.id) ?? [];
      const included = new Set<string>();
      const equipment = [];
      for (const line of lines) {
        if (line.kind !== 'equipment') continue;
        const snapshot =
          (line.productSnapshot as Record<string, string> | null) ?? {};
        let kind: string | null = snapshot.kind ?? null;
        if (kind !== 'panel' && kind !== 'inverter') kind = null;
        if (kind) included.add(kind);
        equipment.push({
          productId: line.productId,
          kind,
          brand: snapshot.brand ?? null,
          model: snapshot.model ?? null,
          description: line.description,
          quantity: new Decimal(line.quantity).toFixed(3),
          lineTotalLkr:
            line.lineTotal === null
              ? null
              : new Decimal(line.lineTotal).toFixed(2),
        });
      }
      return {
        quotationId: quotation.id,
        revisionId: revision.id,
        companyId: delivery.companyId,
        sentAt: revision.sentAt,
        validUntil: revision.validUntil,
        currency: 'LKR' as const,
        totalLkr:
          revision.total === null
            ? null
            : new Decimal(revision.total).toFixed(2),
        capacityKwp:
          revision.capacityKwp === null
            ? null
            : new Decimal(revision.capacityKwp).toFixed(3),
        warrantyTerms: revision.warrantyTerms,
        exclusions: revision.exclusions,
        equipment,
        inclusions: {
          panelEquipment: included.has('panel') ? 'included' : 'not_specified',
          inverterEquipment: included.has('inverter')
            ? 'included'
            : 'not_specified',
        },
      };
    });
    return {
      requestId: request.id,
      offers,
      comparisonNote:
        'Quoted prices may cover different work and equipment. Compare inclusions, exclusions, warranties, and validity before deciding.',
    };
  }

  async customerRevisionHistory(
    customerId: string,
    requestId: string,
    quotationId: string,
    pagination: PaginationParams,
  ) {
    const quotation = await ownedQuotation(
      this.db,
      requestId,
      quotationId,
      customerId,
    );
    const scope = and(
      eq(quotationRevisions.quotationId, quotation.id),
      isNotNull(quotationRevisions.sentAt),
    );
    const all = await this.db.select().from(quotationRevisions).where(scope);
    const page = await this.db
      .select()
      .from(quotationRevisions)
      .where(scope)
      .orderBy(desc(quotationRevisions.revisionNumber))
      .limit(pagination.limit)
      .offset(pagination.offset);
    const items = await Promise.all(
      page.map((revision) => revisionView(this.db, revision)),
    );
    return pageResponse(pagination, all.length, items);
  }

  async customerRevisionDetail(
    customerId: string,
    requestId: string,
    quotationId: string,
    revisionId: string,
  ) {
    const quotation = await ownedQuotation(
      this.db,
      requestId,
      quotationId,
      customerId,
    );
    const [revision] = await this.db
      .select()
      .from(quotationRevisions)
      .where(
        and(
          eq(quotationRevisions.id, revisionId),
          eq(quotationRevisions.quotationId, quotation.id),
          isNotNull(quotationRevisions.sentAt),
        ),
      );
    if (!revision) throw new NotFoundException();
    return revisionView(this.db, revision);
  }

  async declineQuotationRevision(
    customerId: string,
    requestId: string,
    quotationId: string,
    revisionId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(quotationRequests)
        .where(
          and(
            eq(quotationRequests.id, requestId),
            eq(quotationRequests.customerId, customerId),
          ),
        )
        .for('update');
      if (!request) throw new NotFoundException();
      const quotation = await ownedQuotation(
        tx,
        requestId,
        quotationId,
        customerId,
      );
      const [delivery] = await tx
        .select()
        .from(requestDeliveries)
        .where(eq(requestDeliveries.id, quotation.deliveryId))
        .for('update');
      const [revision] = await tx
        .select()
        .from(quotationRevisions)
        .where(
          and(
            eq(quotationRevisions.id, revisionId),
            eq(quotationRevisions.quotationId, quotation.id),
            isNotNull(quotationRevisions.sentAt),
          ),
        )
        .for('update');
      if (!revision) throw new NotFoundException();
      if (
        request.status !== 'submitted' ||
        delivery!.status === 'closed' ||
        delivery!.status === 'cancelled'
      ) {
        throw new ConflictException('This request is no longer active.');
      }
      if (
        revision.status !== 'sent' ||
        !revision.validUntil ||
        new Date() >= new Date(revision.validUntil)
      ) {
        throw new ConflictException(
          'Only an active sent revision can be declined.',
        );
      }
      await tx
        .update(quotationRevisions)
        .set({ status: 'declined' })
        .where(eq(quotationRevisions.id, revision.id));
      return revisionView(tx, { ...revision, status: 'declined' });
    });
  }

  async acceptQuotationRevision(
    customerId: string,
    requestId: string,
    quotationId: string,
    revisionId: string,
  ): Promise<{
    body: {
      installationId: string;
      requestId: string;
      revisionId: string;
      status: 'accepted';
    };
    alreadyExisted: boolean;
  }> {
    try {
      return await this.db.transaction(async (tx) => {
        const revision = await acceptRevisionInTransaction(tx, {
          customerId,
          requestId,
          quotationId,
          revisionId,
        });
        const installationId = randomUUID();
        await tx
          .insert(installations)
          .values({ id: installationId, acceptedRevisionId: revision.id });
        await tx.insert(installationMilestones).values(
          SEQUENCE.map((milestone, index) => ({
            id: randomUUID(),
            installationId,
            position: index + 1,
            kind: milestone,
            status: index === 0 ? 'in_progress' : 'pending',
          })),
        );
        await publishEvent(tx, {
          id: randomUUID(),
          eventKey: `quotation.accepted:${revision.id}`,
          eventType: 'quotation.accepted',
          aggregateKind: 'installation',
          aggregateId: installationId,
          payload: {
            version: 1,
            installationId,
            requestId,
            revisionId: revision.id,
          },
        });
        return {
          body: {
            installationId,
            requestId,
            revisionId: revision.id,
            status: 'accepted' as const,
          },
          alreadyExisted: false,
        };
      });
    } catch (error) {
      if (error instanceof AcceptanceRejected) {
        if (error.failure === AcceptanceFailure.WINNER_EXISTS) {
          const [existing] = await this.db
            .select({ id: installations.id })
            .from(installations)
            .innerJoin(
              quotationRevisions,
              eq(installations.acceptedRevisionId, quotationRevisions.id),
            )
            .where(
              and(
                eq(installations.acceptedRevisionId, revisionId),
                eq(quotationRevisions.quotationId, quotationId),
                eq(quotationRevisions.requestId, requestId),
                eq(quotationRevisions.status, 'accepted'),
              ),
            );
          if (existing) {
            return {
              body: {
                installationId: existing.id,
                requestId,
                revisionId,
                status: 'accepted' as const,
              },
              alreadyExisted: true,
            };
          }
        }
        if (error.failure === AcceptanceFailure.NOT_FOUND) {
          throw new NotFoundException(error.failure);
        }
        throw new ConflictException(error.failure);
      }
      // A concurrent acceptance won the race; the database's own unique index settled it.
      if (pgError(error)?.code === '23505') {
        throw new ConflictException('Acceptance could not be completed.');
      }
      throw error;
    }
  }
}
