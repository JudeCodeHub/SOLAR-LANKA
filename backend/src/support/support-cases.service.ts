import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AssetCategory, Visibility } from '../common/media-policy.js';
import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import {
  installations,
  mediaAssets,
  products,
  quotationRevisions,
  quotations,
  requestDeliveries,
  supportCaseAttachments,
  supportCases,
} from '../db/schema/index.js';
import { imageType } from '../installations/installations.service.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import type { SupportCaseCreate } from './support-cases.schemas.js';

export const SUPPORT_EVIDENCE = AssetCategory.SUPPORT_EVIDENCE;
const MAX_ATTACHMENTS = 5;
const MAX_OPEN_CASES = 10;
const SAFETY_NOTICE =
  'If you smell burning, see sparks, smoke or water, or feel unusual heat, do not touch the ' +
  'equipment. Switch off at the main isolator only if it is safe to reach, keep people away, ' +
  'and call a qualified technician or the emergency services.';

export type SupportCaseRow = typeof supportCases.$inferSelect;

export async function viewCase(tx: Tx, supportCase: SupportCaseRow) {
  const product = supportCase.productId
    ? (
        await tx
          .select()
          .from(products)
          .where(eq(products.id, supportCase.productId))
      )[0]
    : undefined;
  const attachments = await tx
    .select()
    .from(supportCaseAttachments)
    .where(eq(supportCaseAttachments.caseId, supportCase.id))
    .orderBy(supportCaseAttachments.createdAt, supportCaseAttachments.id);
  return {
    id: supportCase.id,
    installationId: supportCase.installationId,
    equipment: product
      ? {
          id: product.id,
          kind: product.kind,
          brand: product.brand,
          model: product.model,
        }
      : null,
    symptom: supportCase.symptom,
    observedCode: supportCase.observedCode,
    unsafeNow: supportCase.unsafeNow,
    status: supportCase.status,
    createdAt: supportCase.createdAt,
    attachments: attachments.map((item) => ({
      assetId: item.assetId,
      createdAt: item.createdAt,
    })),
    // Safety guidance the customer is shown straight away when they report danger.
    safetyNotice: supportCase.unsafeNow ? SAFETY_NOTICE : null,
  };
}

export async function ownedCase(
  tx: Tx,
  customerId: string,
  caseId: string,
  lock = false,
): Promise<SupportCaseRow> {
  const query = tx
    .select()
    .from(supportCases)
    .where(
      and(eq(supportCases.id, caseId), eq(supportCases.customerId, customerId)),
    );
  const [row] = lock ? await query.for('update') : await query;
  if (!row) throw new NotFoundException();
  return row;
}

export async function companyCase(
  tx: Tx,
  companyId: string,
  caseId: string,
): Promise<SupportCaseRow> {
  const [row] = await tx
    .select()
    .from(supportCases)
    .where(
      and(eq(supportCases.id, caseId), eq(supportCases.companyId, companyId)),
    );
  if (!row) throw new NotFoundException();
  return row;
}

export async function readAttachment(
  tx: Tx,
  supportCase: SupportCaseRow,
  assetId: string,
  storage: LocalPrivateStorage,
) {
  const [asset] = await tx
    .select({
      id: mediaAssets.id,
      providerFileId: mediaAssets.providerFileId,
    })
    .from(mediaAssets)
    .innerJoin(
      supportCaseAttachments,
      eq(supportCaseAttachments.assetId, mediaAssets.id),
    )
    .where(
      and(
        eq(mediaAssets.id, assetId),
        eq(supportCaseAttachments.caseId, supportCase.id),
        eq(mediaAssets.visibility, Visibility.PRIVATE),
        eq(mediaAssets.provider, 'local_private'),
      ),
    );
  if (!asset) throw new NotFoundException();
  let content: Buffer;
  try {
    content = storage.read(asset.providerFileId);
  } catch {
    throw new NotFoundException();
  }
  const type = imageType(content);
  if (!type) throw new NotFoundException();
  return { content, mimeType: type.mime, extension: type.extension };
}

/** Ported from the FastAPI backend's `app/api/routes/support.py`. */
@Injectable()
export class SupportCasesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  // ---- the customer ----

  async myCases(customerId: string) {
    const rows = await this.db
      .select()
      .from(supportCases)
      .where(eq(supportCases.customerId, customerId))
      .orderBy(desc(supportCases.createdAt), desc(supportCases.id))
      .limit(100);
    return Promise.all(rows.map((row) => viewCase(this.db, row)));
  }

  async openCase(customerId: string, body: SupportCaseCreate) {
    return this.db.transaction(async (tx) => {
      // The installation must be the customer's own; its company is the only one the case goes to.
      const installation = await installationForScope(tx, body.installationId, {
        customerId,
        lock: true,
      });
      const companyId = await this.ownerCompanyId(tx, installation.id);
      if (body.productId !== null) {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, body.productId));
        if (!product || product.isArchived) throw new NotFoundException();
      }
      const openCases = await tx
        .select({ id: supportCases.id })
        .from(supportCases)
        .where(
          and(
            eq(supportCases.customerId, customerId),
            inArray(supportCases.status, ['open', 'in_progress']),
          ),
        );
      if (openCases.length >= MAX_OPEN_CASES) {
        throw new ConflictException(
          `You already have ${MAX_OPEN_CASES} open support requests.`,
        );
      }
      const id = randomUUID();
      await tx.insert(supportCases).values({
        id,
        customerId,
        companyId,
        installationId: installation.id,
        productId: body.productId,
        symptom: body.symptom,
        observedCode: body.observedCode,
        unsafeNow: body.unsafeNow,
        status: 'open',
      });
      const [row] = await tx
        .select()
        .from(supportCases)
        .where(eq(supportCases.id, id));
      return viewCase(tx, row!);
    });
  }

  private async ownerCompanyId(
    tx: Tx,
    installationId: string,
  ): Promise<string> {
    const [row] = await tx
      .select({ companyId: requestDeliveries.companyId })
      .from(installations)
      .innerJoin(
        quotationRevisions,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .where(eq(installations.id, installationId));
    return row!.companyId;
  }

  async myCase(customerId: string, caseId: string) {
    return viewCase(this.db, await ownedCase(this.db, customerId, caseId));
  }

  async attachPhoto(
    customerId: string,
    caseId: string,
    file: { content: Buffer; mimeType: string },
    storage: LocalPrivateStorage,
  ) {
    return this.db.transaction(async (tx) => {
      const supportCase = await ownedCase(tx, customerId, caseId, true);
      if (
        supportCase.status === 'resolved' ||
        supportCase.status === 'closed'
      ) {
        throw new ConflictException(
          'This support request is finished, so photos cannot be added.',
        );
      }
      const existing = await tx
        .select({ id: supportCaseAttachments.id })
        .from(supportCaseAttachments)
        .where(eq(supportCaseAttachments.caseId, supportCase.id));
      if (existing.length >= MAX_ATTACHMENTS) {
        throw new ConflictException(
          `A support request can have at most ${MAX_ATTACHMENTS} photos.`,
        );
      }
      let fileId: string;
      try {
        fileId = storage.save({
          category: SUPPORT_EVIDENCE,
          content: file.content,
          mimeType: file.mimeType,
        });
      } catch {
        throw new UnprocessableEntityException('Unsupported photo');
      }
      try {
        const assetId = randomUUID();
        await tx.insert(mediaAssets).values({
          id: assetId,
          provider: 'local_private',
          providerFileId: fileId,
          ownerUserId: customerId,
          category: SUPPORT_EVIDENCE,
          parentKind: 'support_case',
          parentId: supportCase.id,
          visibility: Visibility.PRIVATE,
        });
        const linkId = randomUUID();
        await tx
          .insert(supportCaseAttachments)
          .values({ id: linkId, caseId: supportCase.id, assetId });
        const [link] = await tx
          .select()
          .from(supportCaseAttachments)
          .where(eq(supportCaseAttachments.id, linkId));
        return { assetId, createdAt: link!.createdAt };
      } catch (error) {
        storage.delete(fileId);
        throw error;
      }
    });
  }

  async myPhoto(
    customerId: string,
    caseId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const supportCase = await ownedCase(this.db, customerId, caseId);
    return readAttachment(this.db, supportCase, assetId, storage);
  }

  // ---- the installing company ----

  async companyCases(companyId: string) {
    const rows = await this.db
      .select()
      .from(supportCases)
      .where(eq(supportCases.companyId, companyId))
      .orderBy(
        desc(supportCases.unsafeNow),
        desc(supportCases.createdAt),
        desc(supportCases.id),
      )
      .limit(100);
    return Promise.all(rows.map((row) => viewCase(this.db, row)));
  }

  async companyCaseView(companyId: string, caseId: string) {
    return viewCase(this.db, await companyCase(this.db, companyId, caseId));
  }

  async companyPhoto(
    companyId: string,
    caseId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const row = await companyCase(this.db, companyId, caseId);
    return readAttachment(this.db, row, assetId, storage);
  }
}
