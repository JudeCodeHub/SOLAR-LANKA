import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq, max, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { estimatorConfigVersions } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type { EstimatorConfigDraft } from './estimator-config.schema.js';
import { storedSources } from './estimator-config.schema.js';

type ConfigVersion = typeof estimatorConfigVersions.$inferSelect;

/** Ported from the FastAPI backend's `app/api/routes/estimator_config.py`. */
@Injectable()
export class EstimatorConfigService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async lockedDraft(
    tx: NodePgDatabase<typeof schema>,
    versionId: string,
  ): Promise<ConfigVersion> {
    const [version] = await tx
      .select()
      .from(estimatorConfigVersions)
      .where(eq(estimatorConfigVersions.id, versionId))
      .for('update');
    if (!version) throw new NotFoundException();
    if (version.status !== 'draft' || version.isArchived)
      throw new ConflictException();
    return version;
  }

  listVersions() {
    return this.db
      .select()
      .from(estimatorConfigVersions)
      .orderBy(
        desc(estimatorConfigVersions.version),
        estimatorConfigVersions.id,
      );
  }

  async readVersion(versionId: string) {
    const [version] = await this.db
      .select()
      .from(estimatorConfigVersions)
      .where(eq(estimatorConfigVersions.id, versionId));
    if (!version) throw new NotFoundException();
    return version;
  }

  async createDraft(body: EstimatorConfigDraft) {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${body.scenario}))`,
      );
      const [{ value: latest }] = await tx
        .select({ value: max(estimatorConfigVersions.version) })
        .from(estimatorConfigVersions)
        .where(eq(estimatorConfigVersions.scenario, body.scenario));
      const version = (latest ?? 0) + 1;
      const id = randomUUID();
      await tx.insert(estimatorConfigVersions).values({
        id,
        scenario: body.scenario,
        version,
        status: 'draft',
        assumptions: body.assumptions,
        sourceMetadata: storedSources(body),
      });
      return { id, version, status: 'draft' };
    });
  }

  async editDraft(versionId: string, body: EstimatorConfigDraft) {
    return this.db.transaction(async (tx) => {
      const version = await this.lockedDraft(tx, versionId);
      if (body.scenario !== version.scenario) {
        throw new ConflictException(
          'A draft keeps the scenario it was created for.',
        );
      }
      await tx
        .update(estimatorConfigVersions)
        .set({
          assumptions: body.assumptions,
          sourceMetadata: storedSources(body),
        })
        .where(eq(estimatorConfigVersions.id, versionId));
      return {
        id: versionId,
        version: version.version,
        status: version.status,
      };
    });
  }

  async publishDraft(versionId: string) {
    return this.db.transaction(async (tx) => {
      const version = await this.lockedDraft(tx, versionId);
      await tx
        .update(estimatorConfigVersions)
        .set({ status: 'published', publishedAt: new Date().toISOString() })
        .where(eq(estimatorConfigVersions.id, versionId));
      return { id: versionId, version: version.version, status: 'published' };
    });
  }

  async archiveConfig(versionId: string) {
    return this.db.transaction(async (tx) => {
      const [version] = await tx
        .select()
        .from(estimatorConfigVersions)
        .where(eq(estimatorConfigVersions.id, versionId))
        .for('update');
      if (!version) throw new NotFoundException();
      if (version.isArchived) {
        throw new ConflictException(
          'Configuration version is already archived.',
        );
      }
      if (version.status === 'published') {
        const [replacement] = await tx
          .select({ id: estimatorConfigVersions.id })
          .from(estimatorConfigVersions)
          .where(
            sql`${estimatorConfigVersions.scenario} = ${version.scenario} AND
                ${estimatorConfigVersions.version} > ${version.version} AND
                ${estimatorConfigVersions.status} = 'published' AND
                ${estimatorConfigVersions.isArchived} = false`,
          )
          .limit(1);
        if (!replacement) {
          throw new ConflictException(
            'Publish a newer version before archiving this one.',
          );
        }
      }
      await tx
        .update(estimatorConfigVersions)
        .set({ isArchived: true })
        .where(eq(estimatorConfigVersions.id, versionId));
      return {
        id: versionId,
        version: version.version,
        status: version.status,
        isArchived: true,
      };
    });
  }
}
