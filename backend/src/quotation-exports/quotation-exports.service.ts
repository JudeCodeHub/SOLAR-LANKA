import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { evidenceStorage } from '../common/evidence-storage.js';
import {
  outboxEvents,
  quotationExports,
  quotationRevisions,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { ownedQuotation } from '../quotations/customer-quotations.service.js';
import { EXPORT_EVENT } from '../workflows/quotation-export.service.js';
import { pdfHeaders } from '../workflows/quotation-pdf.js';

type Tx = NodePgDatabase<typeof schema>;
type QuotationExportRow = typeof quotationExports.$inferSelect;

export interface ExportView {
  id: string;
  revisionId: string;
  status: 'pending' | 'ready';
}

function toView(row: QuotationExportRow): ExportView {
  return {
    id: row.id,
    revisionId: row.revisionId,
    status: row.status as 'pending' | 'ready',
  };
}

async function ownedExport(
  db: Tx,
  exportId: string,
  userId: string,
): Promise<QuotationExportRow> {
  const [row] = await db
    .select()
    .from(quotationExports)
    .where(
      and(
        eq(quotationExports.id, exportId),
        eq(quotationExports.requesterId, userId),
      ),
    );
  if (!row) throw new NotFoundException();
  return row;
}

/** Ported from the FastAPI backend's `app/api/routes/quotation_exports.py`. */
@Injectable()
export class QuotationExportsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async requestExport(
    userId: string,
    requestId: string,
    quotationId: string,
    revisionId: string,
  ): Promise<ExportView> {
    return this.db.transaction(async (tx) => {
      const quotation = await ownedQuotation(
        tx,
        requestId,
        quotationId,
        userId,
      );
      const [revision] = await tx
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

      await tx
        .insert(quotationExports)
        .values({
          id: randomUUID(),
          revisionId: revision.id,
          requesterId: userId,
        })
        .onConflictDoNothing({
          target: [quotationExports.revisionId, quotationExports.requesterId],
        });
      const [exportRow] = await tx
        .select()
        .from(quotationExports)
        .where(
          and(
            eq(quotationExports.revisionId, revision.id),
            eq(quotationExports.requesterId, userId),
          ),
        );
      if (!exportRow) throw new Error('Export was not found after insert');

      if (exportRow.status === 'pending') {
        await tx
          .insert(outboxEvents)
          .values({
            id: randomUUID(),
            eventKey: `${EXPORT_EVENT}:${exportRow.id}`,
            eventType: EXPORT_EVENT,
            aggregateKind: 'quotation_export',
            aggregateId: exportRow.id,
            payload: { version: 1, exportId: exportRow.id },
          })
          .onConflictDoNothing({ target: outboxEvents.eventKey });
      }
      return toView(exportRow);
    });
  }

  async exportStatus(userId: string, exportId: string): Promise<ExportView> {
    const row = await ownedExport(this.db, exportId, userId);
    return toView(row);
  }

  async exportFile(
    userId: string,
    exportId: string,
  ): Promise<{ content: Buffer; headers: Record<string, string> }> {
    const row = await ownedExport(this.db, exportId, userId);
    if (row.fileId === null) {
      throw new ConflictException('The export is not ready yet');
    }
    const [revision] = await this.db
      .select({ revisionNumber: quotationRevisions.revisionNumber })
      .from(quotationRevisions)
      .where(eq(quotationRevisions.id, row.revisionId));
    if (!revision) throw new NotFoundException();
    const content = evidenceStorage().read(row.fileId);
    return { content, headers: pdfHeaders(revision.revisionNumber) };
  }
}
