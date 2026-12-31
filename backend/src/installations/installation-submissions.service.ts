import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { ValidationException } from '../common/errors/validation.exception.js';
import { AssetCategory, Visibility } from '../common/media-policy.js';
import type { LocalPrivateStorage } from '../common/private-storage.js';
import {
  companyMemberships,
  installationAssignments,
  installationMilestoneEvents,
  installationMilestones,
  installationSubmissions,
  mediaAssets,
  outboxEvents,
  quotationRevisions,
  quotations,
  requestDeliveries,
  installations,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  InstallationMilestone,
  MilestoneStatus,
  REQUIRED_EVIDENCE,
} from './installation-milestones.js';
import { installationForScope } from './installation-scope.js';
import type { Tx } from './installation-scope.js';
import {
  milestoneOutboxEvent,
  startNextStep,
} from './installations.service.js';

export const MAX_PHOTOS = 6;

type Photo = { content: Buffer; mimeType: string };

const invalidPhotos = (message: string) =>
  new ValidationException([
    { location: ['photos'], code: 'invalid_value', message },
  ]);

/** Proof sent by a technician, and the office's decision on it. */
@Injectable()
export class InstallationSubmissionsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** Only this job's supervisor, while still an active technician of the company. */
  private async assertSupervisor(
    tx: Tx,
    installationId: string,
    userId: string,
  ) {
    const [row] = await tx
      .select({ isSupervisor: installationAssignments.isSupervisor })
      .from(installations)
      .innerJoin(
        installationAssignments,
        eq(installationAssignments.installationId, installations.id),
      )
      .innerJoin(
        quotationRevisions,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .innerJoin(
        companyMemberships,
        eq(companyMemberships.companyId, requestDeliveries.companyId),
      )
      .where(
        and(
          eq(installations.id, installationId),
          eq(installationAssignments.technicianId, userId),
          eq(companyMemberships.userId, userId),
          eq(companyMemberships.status, 'active'),
          eq(companyMemberships.role, 'technician'),
        ),
      )
      .for('update', { of: installations });
    // An unassigned job and a job that does not exist look the same.
    if (!row) throw new NotFoundException();
    if (!row.isSupervisor) {
      throw new BusinessConflict('Only the supervisor can send photographs.');
    }
  }

  private async step(tx: Tx, installationId: string, milestoneId: string) {
    const [step] = await tx
      .select()
      .from(installationMilestones)
      .where(
        and(
          eq(installationMilestones.id, milestoneId),
          eq(installationMilestones.installationId, installationId),
        ),
      )
      .for('update');
    if (!step) throw new NotFoundException();
    if (step.status !== MilestoneStatus.IN_PROGRESS) {
      throw new BusinessConflict('This step is not in progress.');
    }
    return step;
  }

  async submit(
    installationId: string,
    milestoneId: string,
    userId: string,
    photos: Photo[],
    note: string | null,
    storage: LocalPrivateStorage,
  ) {
    if (photos.length < 1 || photos.length > MAX_PHOTOS) {
      throw invalidPhotos(`Attach between 1 and ${MAX_PHOTOS} photographs.`);
    }
    if (photos.some((photo) => !photo.mimeType.startsWith('image/'))) {
      throw invalidPhotos('Only photographs can be submitted.');
    }

    const saved: string[] = [];
    try {
      return await this.db.transaction(async (tx) => {
        await this.assertSupervisor(tx, installationId, userId);
        await this.step(tx, installationId, milestoneId);
        const [waiting] = await tx
          .select({ id: installationSubmissions.id })
          .from(installationSubmissions)
          .where(
            and(
              eq(installationSubmissions.milestoneId, milestoneId),
              eq(installationSubmissions.status, 'waiting'),
            ),
          );
        if (waiting) {
          throw new BusinessConflict('This step is already awaiting review.');
        }

        const assetIds: string[] = [];
        for (const photo of photos) {
          let fileId: string;
          try {
            fileId = storage.save({
              category: AssetCategory.INSTALLATION_EVIDENCE,
              content: photo.content,
              mimeType: photo.mimeType,
            });
          } catch {
            throw invalidPhotos('Each photograph must be JPG, PNG or WEBP.');
          }
          saved.push(fileId);
          const assetId = randomUUID();
          await tx.insert(mediaAssets).values({
            id: assetId,
            provider: 'local_private',
            providerFileId: fileId,
            ownerUserId: userId,
            category: AssetCategory.INSTALLATION_EVIDENCE,
            parentKind: 'installation',
            parentId: installationId,
            visibility: Visibility.PRIVATE,
          });
          assetIds.push(assetId);
        }

        const id = randomUUID();
        await tx.insert(installationSubmissions).values({
          id,
          milestoneId,
          submittedBy: userId,
          note,
          assetIds,
        });
        return { id, status: 'waiting' };
      });
    } catch (error) {
      saved.forEach((fileId) => storage.delete(fileId));
      throw error;
    }
  }

  /** The submission and its step, locked, if it is still waiting. */
  private async waiting(
    tx: Tx,
    installationId: string,
    submissionId: string,
    companyId: string,
  ) {
    await installationForScope(tx, installationId, { companyId, lock: true });
    const [row] = await tx
      .select({ submission: installationSubmissions })
      .from(installationSubmissions)
      .innerJoin(
        installationMilestones,
        eq(installationSubmissions.milestoneId, installationMilestones.id),
      )
      .where(
        and(
          eq(installationSubmissions.id, submissionId),
          eq(installationMilestones.installationId, installationId),
        ),
      );
    if (!row) throw new NotFoundException();
    if (row.submission.status !== 'waiting') {
      throw new BusinessConflict('This submission has already been reviewed.');
    }
    const step = await this.step(
      tx,
      installationId,
      row.submission.milestoneId,
    );
    return { submission: row.submission, step };
  }

  /** Approving completes the step, with the photographs as its proof. */
  async approve(
    installationId: string,
    submissionId: string,
    companyId: string,
    actorId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { submission, step } = await this.waiting(
        tx,
        installationId,
        submissionId,
        companyId,
      );
      const [kind] = REQUIRED_EVIDENCE[step.kind as InstallationMilestone];
      await tx
        .update(installationMilestones)
        .set({
          status: MilestoneStatus.COMPLETED,
          evidenceRefs: submission.assetIds.map((assetId) => ({
            kind,
            assetId,
          })),
        })
        .where(eq(installationMilestones.id, step.id));
      await tx
        .update(installationSubmissions)
        .set({
          status: 'approved',
          reviewedBy: actorId,
          reviewedAt: new Date().toISOString(),
        })
        .where(eq(installationSubmissions.id, submission.id));

      const eventId = randomUUID();
      await tx.insert(installationMilestoneEvents).values({
        id: eventId,
        milestoneId: step.id,
        actorId,
        fromStatus: step.status,
        toStatus: MilestoneStatus.COMPLETED,
      });
      await tx
        .insert(outboxEvents)
        .values(
          milestoneOutboxEvent(
            { id: eventId, milestoneId: step.id },
            installationId,
          ),
        );
      await startNextStep(tx, step, actorId);
      return { id: submission.id, status: 'approved' };
    });
  }

  /** The step stays in progress so the technician can send it again. */
  async giveBack(
    installationId: string,
    submissionId: string,
    companyId: string,
    actorId: string,
    reason: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { submission } = await this.waiting(
        tx,
        installationId,
        submissionId,
        companyId,
      );
      await tx
        .update(installationSubmissions)
        .set({
          status: 'returned',
          returnReason: reason,
          reviewedBy: actorId,
          reviewedAt: new Date().toISOString(),
        })
        .where(eq(installationSubmissions.id, submission.id));
      return { id: submission.id, status: 'returned' };
    });
  }
}
