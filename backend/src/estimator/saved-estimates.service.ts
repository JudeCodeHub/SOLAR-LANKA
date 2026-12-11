import { randomUUID } from 'node:crypto';

import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { savedEstimates } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { EstimatesService } from './estimates.service.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';

function summaryFor(saved: typeof savedEstimates.$inferSelect) {
  const result = saved.resultSnapshot as {
    scenario: string;
    configVersion: number;
    sizing: {
      panelCount: { minimum: number; maximum: number };
      capacityKwp: { minimum: string; maximum: string };
    };
  };
  return {
    id: saved.id,
    createdAt: saved.createdAt,
    scenario: result.scenario,
    configVersion: result.configVersion,
    panelCountMinimum: result.sizing.panelCount.minimum,
    panelCountMaximum: result.sizing.panelCount.maximum,
    capacityKwpMinimum: result.sizing.capacityKwp.minimum,
    capacityKwpMaximum: result.sizing.capacityKwp.maximum,
  };
}

/** Ported from the FastAPI backend's `app/api/routes/saved_estimates.py`. */
@Injectable()
export class SavedEstimatesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    private readonly estimates: EstimatesService,
  ) {}

  async listSavedEstimates(userId: string, pagination: PaginationParams) {
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(savedEstimates)
      .where(eq(savedEstimates.userId, userId));
    const rows = await this.db
      .select()
      .from(savedEstimates)
      .where(eq(savedEstimates.userId, userId))
      .orderBy(desc(savedEstimates.createdAt), desc(savedEstimates.id))
      .limit(pagination.limit)
      .offset(pagination.offset);
    return pageResponse(pagination, total, rows.map(summaryFor));
  }

  async savedEstimateDetail(userId: string, estimateId: string) {
    const [saved] = await this.db
      .select()
      .from(savedEstimates)
      .where(
        and(
          eq(savedEstimates.id, estimateId),
          eq(savedEstimates.userId, userId),
        ),
      );
    if (!saved) throw new NotFoundException();
    const estimate = saved.resultSnapshot as { sources: unknown };
    const config = saved.configurationSnapshot as {
      id: string;
      scenario: string;
      version: number;
      publishedAt: string;
      assumptions: unknown;
    };
    return {
      id: saved.id,
      createdAt: saved.createdAt,
      inputs: saved.inputSnapshot,
      configuration: {
        id: config.id,
        scenario: config.scenario,
        version: config.version,
        publishedAt: config.publishedAt,
        assumptions: config.assumptions,
        sources: estimate.sources,
      },
      estimate: saved.resultSnapshot,
    };
  }

  async saveEstimate(userId: string, inputs: EstimatorInputs) {
    const config = await this.estimates.latestPublishedConfig(
      inputs.connectionScheme,
    );
    if (!config) throw new ServiceUnavailableException();
    let preview: ReturnType<EstimatesService['buildPreview']>;
    try {
      preview = this.estimates.buildPreview(inputs, config);
    } catch {
      throw new ServiceUnavailableException();
    }
    const snapshot = {
      id: config.id,
      scenario: config.scenario,
      version: config.version,
      publishedAt: config.publishedAt,
      assumptions: structuredClone(config.assumptions),
      sourceMetadata: structuredClone(config.sourceMetadata),
    };
    const id = randomUUID();
    await this.db.insert(savedEstimates).values({
      id,
      userId,
      configVersionId: config.id,
      inputSnapshot: inputs,
      configurationSnapshot: snapshot,
      resultSnapshot: preview,
    });
    return { id, estimate: preview };
  }
}
