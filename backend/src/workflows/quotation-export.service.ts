import { and, lt, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AssetCategory } from '../common/media-policy.js';
import type { LocalPrivateStorage } from '../common/private-storage.js';
import {
  companies,
  quotationExports,
  quotationRevisions,
  quotations,
  requestDeliveries,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { revisionView } from '../quotations/quotation-views.js';
import { renderRevisionPdf } from './quotation-pdf.js';

type Tx = NodePgDatabase<typeof schema>;

export const EXPORT_EVENT = 'quotation.export_requested';

/**
 * Generate a private exported PDF once per export record, however often the job is retried.
 * Ported from the FastAPI backend's `app/services/quotation_export.py`.
 * Returns true when this call produced the file; a replay finds it already there.
 */
export async function buildExport(
  tx: Tx,
  exportId: string,
  storage: LocalPrivateStorage,
): Promise<boolean> {
  const [exportRow] = await tx
    .select()
    .from(quotationExports)
    .where(eq(quotationExports.id, exportId))
    .for('update');
  if (!exportRow) throw new Error('Export was not found');
  if (exportRow.fileId !== null) return false;

  const [revision] = await tx
    .select()
    .from(quotationRevisions)
    .where(eq(quotationRevisions.id, exportRow.revisionId));
  if (!revision) throw new Error('Revision for export was not found');

  const [companyRow] = await tx
    .select({ name: companies.name })
    .from(companies)
    .innerJoin(requestDeliveries, eq(requestDeliveries.companyId, companies.id))
    .innerJoin(quotations, eq(quotations.deliveryId, requestDeliveries.id))
    .where(eq(quotations.id, revision.quotationId));
  if (!companyRow) throw new Error('Company for export was not found');

  const view = await revisionView(tx, revision);
  const content = await renderRevisionPdf(companyRow.name, view);
  // The name is the export's own id, so a file left by a crashed attempt is recognisable.
  const fileId = exportId.replaceAll('-', '');
  if (storage.exists(fileId)) storage.delete(fileId);
  storage.save({
    category: AssetCategory.QUOTATION_DOCUMENT,
    content,
    mimeType: 'application/pdf',
    fileId,
  });
  try {
    await tx
      .update(quotationExports)
      .set({ fileId, status: 'ready', readyAt: new Date().toISOString() })
      .where(eq(quotationExports.id, exportId));
  } catch (error) {
    storage.delete(fileId);
    throw error;
  }
  return true;
}

const KEEP_READY_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const PENDING_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Remove old exports and files a crashed attempt left; no other private file is touched. */
export async function cleanupExports(
  db: Tx,
  storage: LocalPrivateStorage,
  now: Date = new Date(),
  params: { keepMs?: number; staleMs?: number } = {},
): Promise<{ expired: number; stray: number }> {
  const keepMs = params.keepMs ?? KEEP_READY_FOR_MS;
  const staleMs = params.staleMs ?? PENDING_STALE_AFTER_MS;

  const expiredRows = await db
    .select()
    .from(quotationExports)
    .where(
      and(
        eq(quotationExports.status, 'ready'),
        lt(
          quotationExports.readyAt,
          new Date(now.getTime() - keepMs).toISOString(),
        ),
      ),
    );
  let expired = 0;
  for (const row of expiredRows) {
    if (row.fileId !== null && storage.exists(row.fileId)) {
      storage.delete(row.fileId);
    }
    await db.delete(quotationExports).where(eq(quotationExports.id, row.id));
    expired += 1;
  }

  const staleRows = await db
    .select()
    .from(quotationExports)
    .where(
      and(
        eq(quotationExports.status, 'pending'),
        lt(
          quotationExports.createdAt,
          new Date(now.getTime() - staleMs).toISOString(),
        ),
      ),
    );
  let stray = 0;
  for (const row of staleRows) {
    const fileId = row.id.replaceAll('-', '');
    if (storage.exists(fileId)) {
      storage.delete(fileId);
      stray += 1;
    }
  }

  return { expired, stray };
}
