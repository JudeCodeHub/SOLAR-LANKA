import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AssetCategory, Visibility } from '../common/media-policy.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { LocalPrivateStorage } from '../common/private-storage.js';
import {
  installationInternalNotes,
  installationMilestoneEvents,
  installationMilestones,
  installations,
  mediaAssets,
  outboxEvents,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  canTransition,
  InstallationMilestone,
  MilestoneStatus,
  REQUIRED_EVIDENCE,
} from './installation-milestones.js';
import { installationForScope, scopeQuery } from './installation-scope.js';
import type { Installation, Tx } from './installation-scope.js';
import type {
  MilestoneScheduleUpdate,
  MilestoneTransition,
} from './installations.schemas.js';

type InstallationMilestoneRow = typeof installationMilestones.$inferSelect;

const EVIDENCE_CATEGORY = AssetCategory.INSTALLATION_EVIDENCE;

function milestoneOutboxEvent(
  event: { id: string; milestoneId: string },
  installationId: string,
) {
  return {
    id: randomUUID(),
    eventKey: `installation.milestone_changed:${event.id}`,
    eventType: 'installation.milestone_changed',
    aggregateKind: 'installation',
    aggregateId: installationId,
    payload: {
      version: 1,
      installationId,
      milestoneId: event.milestoneId,
      historyEventId: event.id,
    },
  };
}

/** Ported from the FastAPI backend's `app/api/routes/installations.py`. */
@Injectable()
export class InstallationsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private async installationPage(
    params: PaginationParams & { customerId?: string; companyId?: string },
  ) {
    const scoped = await scopeQuery(this.db, params);
    const ids = scoped.map((row) => row.id);
    const total = ids.length;
    if (ids.length === 0) return pageResponse(params, 0, []);

    const rows = await this.db
      .select()
      .from(installations)
      .where(inArray(installations.id, ids))
      .orderBy(desc(installations.createdAt), desc(installations.id))
      .limit(params.limit)
      .offset(params.offset);

    const milestoneTotals = rows.length
      ? await this.db
          .select({
            installationId: installationMilestones.installationId,
            completed: sql<number>`count(*) filter (where ${installationMilestones.status} = ${MilestoneStatus.COMPLETED})`,
            total: sql<number>`count(*)`,
          })
          .from(installationMilestones)
          .where(
            inArray(
              installationMilestones.installationId,
              rows.map((row) => row.id),
            ),
          )
          .groupBy(installationMilestones.installationId)
      : [];
    const totals = new Map(
      milestoneTotals.map((row) => [
        row.installationId,
        { completed: Number(row.completed), total: Number(row.total) },
      ]),
    );

    return pageResponse(
      params,
      total,
      rows.map((row) => ({
        id: row.id,
        acceptedRevisionId: row.acceptedRevisionId,
        createdAt: row.createdAt,
        completedMilestones: totals.get(row.id)?.completed ?? 0,
        totalMilestones: totals.get(row.id)?.total ?? 0,
      })),
    );
  }

  async listCustomerInstallations(
    customerId: string,
    pagination: PaginationParams,
  ) {
    return this.installationPage({ ...pagination, customerId });
  }

  async listCompanyInstallations(
    companyId: string,
    pagination: PaginationParams,
  ) {
    return this.installationPage({ ...pagination, companyId });
  }

  private async progress(installation: Installation) {
    const rows = await this.db
      .select()
      .from(installationMilestones)
      .where(eq(installationMilestones.installationId, installation.id))
      .orderBy(asc(installationMilestones.position));
    const history = rows.length
      ? await this.db
          .select()
          .from(installationMilestoneEvents)
          .where(
            inArray(
              installationMilestoneEvents.milestoneId,
              rows.map((row) => row.id),
            ),
          )
          .orderBy(
            asc(installationMilestoneEvents.createdAt),
            asc(installationMilestoneEvents.id),
          )
      : [];
    return {
      id: installation.id,
      acceptedRevisionId: installation.acceptedRevisionId,
      createdAt: installation.createdAt,
      milestones: rows.map((row) => ({
        id: row.id,
        position: row.position,
        kind: row.kind,
        status: row.status,
        evidence: row.evidenceRefs as Array<{ kind: string; assetId: string }>,
      })),
      history: history.map((event) => ({
        id: event.id,
        milestoneId: event.milestoneId,
        actorId: event.actorId,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        reason: event.reason,
        delayUntil: event.delayUntil,
        nextAction: event.nextAction,
        createdAt: event.createdAt,
      })),
    };
  }

  async customerInstallationProgress(
    installationId: string,
    customerId: string,
  ) {
    const installation = await installationForScope(this.db, installationId, {
      customerId,
    });
    return this.progress(installation);
  }

  async companyInstallationProgress(installationId: string, companyId: string) {
    const installation = await installationForScope(this.db, installationId, {
      companyId,
    });
    return this.progress(installation);
  }

  async transitionMilestone(
    installationId: string,
    milestoneId: string,
    companyId: string,
    actorId: string,
    body: MilestoneTransition,
  ) {
    return this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      const [milestone] = await tx
        .select()
        .from(installationMilestones)
        .where(
          and(
            eq(installationMilestones.id, milestoneId),
            eq(installationMilestones.installationId, installationId),
          ),
        )
        .for('update');
      if (!milestone) throw new NotFoundException();

      const predecessorCompleted = await this.predecessorCompleted(
        tx,
        milestone,
      );

      if (
        body.evidence.length > 0 &&
        body.status !== MilestoneStatus.COMPLETED
      ) {
        throw new ConflictException(
          'Evidence can only be attached when completing a milestone.',
        );
      }
      const evidenceKinds = new Set(body.evidence.map((item) => item.kind));
      const assetIds = new Set(body.evidence.map((item) => item.assetId));
      if (
        evidenceKinds.size !== body.evidence.length ||
        assetIds.size !== body.evidence.length
      ) {
        throw new ConflictException('Duplicate milestone evidence.');
      }
      if (body.status === MilestoneStatus.COMPLETED) {
        const required =
          REQUIRED_EVIDENCE[milestone.kind as InstallationMilestone];
        const sameSet =
          required.size === evidenceKinds.size &&
          [...required].every((kind) => evidenceKinds.has(kind));
        if (!sameSet) {
          throw new ConflictException(
            'Required milestone evidence is missing or unsupported.',
          );
        }
        const assets = assetIds.size
          ? await tx
              .select()
              .from(mediaAssets)
              .where(
                and(
                  inArray(mediaAssets.id, [...assetIds]),
                  eq(mediaAssets.parentKind, 'installation'),
                  eq(mediaAssets.parentId, installationId),
                  eq(mediaAssets.category, 'installation_evidence'),
                  eq(mediaAssets.visibility, Visibility.PRIVATE),
                ),
              )
          : [];
        if (
          assets.some((asset) => asset.publicUrl !== null) ||
          assets.length !== assetIds.size
        ) {
          throw new ConflictException(
            'Milestone evidence does not belong to this installation.',
          );
        }
      }
      if (
        !canTransition(milestone.status as MilestoneStatus, body.status, {
          milestone: milestone.kind as InstallationMilestone,
          predecessorCompleted,
          verifiedEvidence: evidenceKinds,
          resetReason: body.reason,
        })
      ) {
        throw new ConflictException('Milestone transition is not allowed.');
      }

      const priorStatus = milestone.status;
      const evidenceRefs =
        body.status === MilestoneStatus.COMPLETED
          ? body.evidence.map((item) => ({
              kind: item.kind,
              assetId: item.assetId,
            }))
          : milestone.evidenceRefs;
      await tx
        .update(installationMilestones)
        .set({ status: body.status, evidenceRefs })
        .where(eq(installationMilestones.id, milestone.id));

      const eventId = randomUUID();
      await tx.insert(installationMilestoneEvents).values({
        id: eventId,
        milestoneId: milestone.id,
        actorId,
        fromStatus: priorStatus,
        toStatus: body.status,
        reason: body.reason,
        delayUntil: body.delayUntil,
        nextAction: body.nextAction,
      });
      await tx
        .insert(outboxEvents)
        .values(
          milestoneOutboxEvent(
            { id: eventId, milestoneId: milestone.id },
            installationId,
          ),
        );

      return {
        id: milestone.id,
        position: milestone.position,
        kind: milestone.kind,
        status: body.status,
      };
    });
  }

  private async predecessorCompleted(
    tx: Tx,
    milestone: InstallationMilestoneRow,
  ): Promise<boolean> {
    if (milestone.position === 1) return true;
    const [predecessor] = await tx
      .select({ status: installationMilestones.status })
      .from(installationMilestones)
      .where(
        and(
          eq(installationMilestones.installationId, milestone.installationId),
          eq(installationMilestones.position, milestone.position - 1),
        ),
      );
    return predecessor?.status === MilestoneStatus.COMPLETED;
  }

  async recordMilestoneUpdate(
    installationId: string,
    milestoneId: string,
    companyId: string,
    actorId: string,
    body: MilestoneScheduleUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      const [milestone] = await tx
        .select()
        .from(installationMilestones)
        .where(
          and(
            eq(installationMilestones.id, milestoneId),
            eq(installationMilestones.installationId, installationId),
          ),
        )
        .for('update');
      if (!milestone) throw new NotFoundException();
      if (
        body.delayUntil === null &&
        !(body.nextAction && body.nextAction.trim())
      ) {
        throw new UnprocessableEntityException(
          'Specify a delay or next action.',
        );
      }
      const eventId = randomUUID();
      await tx.insert(installationMilestoneEvents).values({
        id: eventId,
        milestoneId: milestone.id,
        actorId,
        fromStatus: milestone.status,
        toStatus: milestone.status,
        reason: body.reason.trim(),
        delayUntil: body.delayUntil,
        nextAction: body.nextAction,
      });
      await tx
        .insert(outboxEvents)
        .values(
          milestoneOutboxEvent(
            { id: eventId, milestoneId: milestone.id },
            installationId,
          ),
        );
      const [event] = await tx
        .select()
        .from(installationMilestoneEvents)
        .where(eq(installationMilestoneEvents.id, eventId));
      return {
        id: event!.id,
        milestoneId: event!.milestoneId,
        actorId: event!.actorId,
        fromStatus: event!.fromStatus,
        toStatus: event!.toStatus,
        reason: event!.reason,
        delayUntil: event!.delayUntil,
        nextAction: event!.nextAction,
        createdAt: event!.createdAt,
      };
    });
  }

  async createInternalNote(
    installationId: string,
    companyId: string,
    actorId: string,
    body: { body: string },
  ) {
    await installationForScope(this.db, installationId, { companyId });
    const id = randomUUID();
    await this.db
      .insert(installationInternalNotes)
      .values({ id, installationId, actorId, body: body.body });
    const [note] = await this.db
      .select()
      .from(installationInternalNotes)
      .where(eq(installationInternalNotes.id, id));
    return note!;
  }

  async listInternalNotes(
    installationId: string,
    companyId: string,
    limit: number,
  ) {
    await installationForScope(this.db, installationId, { companyId });
    return this.db
      .select()
      .from(installationInternalNotes)
      .where(eq(installationInternalNotes.installationId, installationId))
      .orderBy(
        desc(installationInternalNotes.createdAt),
        desc(installationInternalNotes.id),
      )
      .limit(limit);
  }

  async uploadEvidence(
    installationId: string,
    companyId: string,
    actorId: string,
    file: { content: Buffer; mimeType: string },
    storage: LocalPrivateStorage,
  ) {
    await installationForScope(this.db, installationId, { companyId });
    let fileId: string;
    try {
      fileId = storage.save({
        category: EVIDENCE_CATEGORY,
        content: file.content,
        mimeType: file.mimeType,
      });
    } catch {
      throw new UnprocessableEntityException('Unsupported evidence file');
    }
    const id = randomUUID();
    try {
      await this.db.insert(mediaAssets).values({
        id,
        provider: 'local_private',
        providerFileId: fileId,
        ownerUserId: actorId,
        category: EVIDENCE_CATEGORY,
        parentKind: 'installation',
        parentId: installationId,
        visibility: Visibility.PRIVATE,
      });
    } catch (error) {
      storage.delete(fileId);
      throw error;
    }
    return { id };
  }

  async downloadEvidence(
    installationId: string,
    companyId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    await installationForScope(this.db, installationId, { companyId });
    const [asset] = await this.db
      .select()
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, assetId),
          eq(mediaAssets.category, 'installation_evidence'),
          eq(mediaAssets.parentKind, 'installation'),
          eq(mediaAssets.parentId, installationId),
          eq(mediaAssets.visibility, Visibility.PRIVATE),
          eq(mediaAssets.provider, 'local_private'),
        ),
      );
    if (!asset || asset.publicUrl !== null) throw new NotFoundException();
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
}

const IMAGE_SIGNATURES: ReadonlyArray<[Buffer, string, string]> = [
  [Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg', 'jpg'],
  [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    'image/png',
    'png',
  ],
];

export function imageType(
  content: Buffer,
): { mime: string; extension: string } | null {
  for (const [signature, mime, extension] of IMAGE_SIGNATURES) {
    if (content.subarray(0, signature.length).equals(signature))
      return { mime, extension };
  }
  if (
    content.subarray(0, 4).toString('latin1') === 'RIFF' &&
    content.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return { mime: 'image/webp', extension: 'webp' };
  }
  return null;
}
