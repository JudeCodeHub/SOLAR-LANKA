import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { ValidationException } from '../common/errors/validation.exception.js';
import { AssetCategory, Visibility } from '../common/media-policy.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { LocalPrivateStorage } from '../common/private-storage.js';
import {
  appUsers,
  installationInternalNotes,
  installationMilestoneEvents,
  installationMilestones,
  installationSubmissions,
  installations,
  mediaAssets,
  outboxEvents,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  user,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  canTransition,
  InstallationMilestone,
  MilestoneStatus,
  REQUIRED_EVIDENCE,
} from './installation-milestones.js';
import { summarise } from './installation-summary.js';
import {
  announceStepDone,
  dayName,
  STEP_NAMES,
  tellCustomer,
} from '../messages/auto-messages.js';
import { cancelJobVisits } from '../site-visits/visit-events.js';
import { requirePayment } from './step-payments.js';
import { closeStepVisits } from '../site-visits/visit-events.js';
import {
  installationForScope,
  requireActive,
  scopeQuery,
} from './installation-scope.js';
import type { Installation, Tx } from './installation-scope.js';
import type {
  MilestoneScheduleUpdate,
  MilestoneTransition,
} from './installations.schemas.js';

type InstallationMilestoneRow = typeof installationMilestones.$inferSelect;

const EVIDENCE_CATEGORY = AssetCategory.INSTALLATION_EVIDENCE;

export function milestoneOutboxEvent(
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

/** Completing a step starts the one after it, so nobody has to. */
export async function startNextStep(
  tx: Tx,
  completed: { installationId: string; position: number },
  actorId: string,
): Promise<void> {
  const [next] = await tx
    .update(installationMilestones)
    .set({ status: MilestoneStatus.IN_PROGRESS })
    .where(
      and(
        eq(installationMilestones.installationId, completed.installationId),
        eq(installationMilestones.position, completed.position + 1),
        eq(installationMilestones.status, MilestoneStatus.PENDING),
      ),
    )
    .returning({ id: installationMilestones.id });
  // The last step has none after it.
  if (!next) return;
  const eventId = randomUUID();
  await tx.insert(installationMilestoneEvents).values({
    id: eventId,
    milestoneId: next.id,
    actorId,
    fromStatus: MilestoneStatus.PENDING,
    toStatus: MilestoneStatus.IN_PROGRESS,
  });
  await tx
    .insert(outboxEvents)
    .values(
      milestoneOutboxEvent(
        { id: eventId, milestoneId: next.id },
        completed.installationId,
      ),
    );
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

    const installationIds = rows.map((row) => row.id);
    const [summaries, jobs, waiting] = await Promise.all([
      this.summaries(
        installationIds,
        new Set(rows.filter((row) => row.cancelledAt).map((row) => row.id)),
      ),
      this.jobs(installationIds),
      params.companyId ? this.waitingReview(installationIds) : null,
    ]);

    return pageResponse(
      params,
      total,
      rows.map((row) => ({
        id: row.id,
        acceptedRevisionId: row.acceptedRevisionId,
        createdAt: row.createdAt,
        ...jobs.get(row.id)!,
        ...summaries.get(row.id)!,
        ...(waiting && { awaitingReview: waiting.has(row.id) }),
      })),
    );
  }

  private async summaries(installationIds: string[], cancelled: Set<string>) {
    const steps = installationIds.length
      ? await this.db
          .select()
          .from(installationMilestones)
          .where(
            inArray(installationMilestones.installationId, installationIds),
          )
      : [];
    const events = steps.length
      ? await this.db
          .select()
          .from(installationMilestoneEvents)
          .where(
            inArray(
              installationMilestoneEvents.milestoneId,
              steps.map((step) => step.id),
            ),
          )
          .orderBy(
            asc(installationMilestoneEvents.createdAt),
            asc(installationMilestoneEvents.id),
          )
      : [];
    return new Map(
      installationIds.map((id) => [
        id,
        summarise(
          steps.filter((step) => step.installationId === id),
          events,
          cancelled.has(id),
        ),
      ]),
    );
  }

  private async waitingReview(installationIds: string[]) {
    const rows = await this.db
      .select({ id: installationMilestones.installationId })
      .from(installationSubmissions)
      .innerJoin(
        installationMilestones,
        eq(installationSubmissions.milestoneId, installationMilestones.id),
      )
      .where(
        and(
          inArray(installationMilestones.installationId, installationIds),
          eq(installationSubmissions.status, 'waiting'),
        ),
      );
    return new Set(rows.map((row) => row.id));
  }

  /** Proof sent by technicians. Company side only: customers never see it. */
  private async submissions(installationId: string) {
    return this.db
      .select({
        id: installationSubmissions.id,
        milestoneId: installationSubmissions.milestoneId,
        status: installationSubmissions.status,
        note: installationSubmissions.note,
        assetIds: installationSubmissions.assetIds,
        returnReason: installationSubmissions.returnReason,
        reviewedAt: installationSubmissions.reviewedAt,
        createdAt: installationSubmissions.createdAt,
        submittedByName: user.name,
      })
      .from(installationSubmissions)
      .innerJoin(
        installationMilestones,
        eq(installationSubmissions.milestoneId, installationMilestones.id),
      )
      .innerJoin(appUsers, eq(appUsers.id, installationSubmissions.submittedBy))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(eq(installationMilestones.installationId, installationId))
      .orderBy(
        asc(installationSubmissions.createdAt),
        asc(installationSubmissions.id),
      );
  }

  /** Whose installation each one is, where, and how large. */
  private async jobs(installationIds: string[]) {
    const rows = installationIds.length
      ? await this.db
          .select({
            id: installations.id,
            customerName: user.name,
            requirements: quotationRequests.requirements,
            capacityKwp: quotationRevisions.capacityKwp,
          })
          .from(installations)
          .innerJoin(
            quotationRevisions,
            eq(installations.acceptedRevisionId, quotationRevisions.id),
          )
          .innerJoin(
            quotations,
            eq(quotationRevisions.quotationId, quotations.id),
          )
          .innerJoin(
            requestDeliveries,
            eq(quotations.deliveryId, requestDeliveries.id),
          )
          .innerJoin(
            quotationRequests,
            eq(requestDeliveries.requestId, quotationRequests.id),
          )
          .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
          .leftJoin(user, eq(user.id, appUsers.clerkSubject))
          .where(inArray(installations.id, installationIds))
      : [];
    return new Map(
      rows.map((row) => [
        row.id,
        {
          customerName: row.customerName ?? null,
          district:
            (row.requirements as { district?: string }).district ?? null,
          capacityKwp: row.capacityKwp,
        },
      ]),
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
      cancelledAt: installation.cancelledAt,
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
    const jobs = await this.jobs([installation.id]);
    return {
      ...jobs.get(installation.id)!,
      ...(await this.progress(installation)),
      submissions: await this.submissions(installation.id),
    };
  }

  async transitionMilestone(
    installationId: string,
    milestoneId: string,
    companyId: string,
    actorId: string,
    body: MilestoneTransition,
  ) {
    return this.db.transaction(async (tx) => {
      requireActive(
        await installationForScope(tx, installationId, {
          companyId,
          lock: true,
        }),
      );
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
      const [waiting] = await tx
        .select({ id: installationSubmissions.id })
        .from(installationSubmissions)
        .where(
          and(
            eq(installationSubmissions.milestoneId, milestone.id),
            eq(installationSubmissions.status, 'waiting'),
          ),
        );
      if (waiting) {
        throw new BusinessConflict('Review the submitted photographs first.');
      }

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
        await requirePayment(tx, installationId, milestone.kind);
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
      if (body.status === MilestoneStatus.COMPLETED) {
        await closeStepVisits(tx, installationId, milestone.kind, actorId);
        await startNextStep(tx, milestone, actorId);
        await announceStepDone(tx, milestone);
      }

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
      requireActive(
        await installationForScope(tx, installationId, {
          companyId,
          lock: true,
        }),
      );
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
        throw new ValidationException([
          {
            location: ['delayUntil'],
            code: 'invalid_value',
            message: 'Specify a delay or next action.',
          },
        ]);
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
      if (body.delayUntil) {
        await tellCustomer(
          tx,
          installationId,
          `delay:${eventId}`,
          `${STEP_NAMES[milestone.kind]} has been delayed.\nReason: ${body.reason.trim()}\nExpected date: ${dayName(body.delayUntil)}`,
        );
      }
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

  /**
   * The job stops: nothing more is booked or sent, payments stay on record and
   * it cannot be undone.
   */
  async cancelJob(installationId: string, companyId: string, actorId: string) {
    await this.db.transaction(async (tx) => {
      requireActive(
        await installationForScope(tx, installationId, {
          companyId,
          lock: true,
        }),
      );
      const open = await tx
        .select({ id: installationMilestones.id })
        .from(installationMilestones)
        .where(
          and(
            eq(installationMilestones.installationId, installationId),
            ne(installationMilestones.status, MilestoneStatus.COMPLETED),
          ),
        );
      if (!open.length) {
        throw new BusinessConflict(
          'A completed installation cannot be cancelled.',
        );
      }
      await tx
        .update(installations)
        .set({ cancelledAt: new Date().toISOString(), cancelledBy: actorId })
        .where(eq(installations.id, installationId));
      await cancelJobVisits(tx, installationId, actorId);
      await tellCustomer(
        tx,
        installationId,
        `job:${installationId}:cancelled`,
        'Your installation has been cancelled.',
      );
    });
    return this.companyInstallationProgress(installationId, companyId);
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
    requireActive(
      await installationForScope(this.db, installationId, { companyId }),
    );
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
    const type =
      content.subarray(0, 5).toString('latin1') === '%PDF-'
        ? { mime: 'application/pdf', extension: 'pdf' }
        : imageType(content);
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
