import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { estimatorConfigVersions } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { calculateFinancial } from './estimator-finance.js';
import { calculateSizing } from './estimator-engine.js';
import type { EstimatorConfigRow } from './estimator-engine.js';
import { SUPPORTED_SCENARIOS, ConnectionScheme } from './estimator-scenario.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';

const SOURCE_TOPICS = ['yield', 'tariff', 'cost', 'export'] as const;

/** Use one calculation and response path for public previews and saved estimates. */
@Injectable()
export class EstimatesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async latestPublishedConfig(
    scheme: ConnectionScheme = ConnectionScheme.NET_METERING,
  ): Promise<typeof estimatorConfigVersions.$inferSelect | null> {
    const [row] = await this.db
      .select()
      .from(estimatorConfigVersions)
      .where(
        and(
          eq(
            estimatorConfigVersions.scenario,
            SUPPORTED_SCENARIOS[scheme].identifier,
          ),
          eq(estimatorConfigVersions.status, 'published'),
          eq(estimatorConfigVersions.isArchived, false),
        ),
      )
      .orderBy(desc(estimatorConfigVersions.version))
      .limit(1);
    return row ?? null;
  }

  buildPreview(
    inputs: EstimatorInputs,
    config: EstimatorConfigRow & { id: string; version: number },
  ) {
    const sizing = calculateSizing(inputs, config);
    const financial = calculateFinancial(inputs, config);
    const sourceMetadata = config.sourceMetadata as Record<string, unknown>;
    const sources: Record<string, unknown> = {};
    for (const topic of SOURCE_TOPICS) {
      const raw = sourceMetadata[topic];
      if (typeof raw !== 'object' || raw === null) continue;
      const r = raw as Record<string, unknown>;
      const publicSource: Record<string, unknown> = {
        publisher: r.publisher ?? null,
        title: r.title ?? null,
        unit: r.unit ?? null,
        reviewedOn: r.reviewedOn ?? null,
        effectiveFrom: r.effectiveFrom ?? null,
        limitation: r.limitation ?? null,
      };
      if (topic !== 'cost') publicSource.url = r.url ?? null;
      sources[topic] = publicSource;
    }
    return {
      scenario: config.scenario,
      configId: config.id,
      configVersion: config.version,
      sizing,
      financial,
      sources,
      disclaimer:
        'Planning estimate only; not an installation design or savings guarantee.',
    };
  }
}
