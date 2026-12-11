import { z } from 'zod';

const SourceSnapshotSchema = z
  .object({
    publisher: z.string().min(1).max(200),
    title: z.string().min(1).max(300),
    url: z.string().url(),
    unit: z.string().min(1).max(80),
    reviewedOn: z.string(),
    effectiveFrom: z.string().nullable().default(null),
    limitation: z.string().min(1).max(1000),
    basis: z.literal('installer_quote').nullable().default(null),
  })
  .strict();

const SourceSnapshotsSchema = z
  .object({
    yield: SourceSnapshotSchema,
    tariff: SourceSnapshotSchema,
    cost: SourceSnapshotSchema,
    export: SourceSnapshotSchema.nullable().default(null),
  })
  .strict();

export const EstimatorConfigDraftSchema = z
  .object({
    scenario: z
      .enum([
        'grid_net_metering_no_backup',
        'grid_net_accounting_no_backup',
        'grid_net_plus_no_backup',
      ])
      .default('grid_net_metering_no_backup'),
    assumptions: z
      .record(z.string(), z.unknown())
      .refine((v) => Object.keys(v).length > 0),
    sourceMetadata: SourceSnapshotsSchema,
  })
  .strict()
  .superRefine((body, ctx) => {
    if (
      body.scenario !== 'grid_net_metering_no_backup' &&
      (body.sourceMetadata.export === null ||
        body.sourceMetadata.export.effectiveFrom === null ||
        !('exportRateLkrPerKwh' in body.assumptions))
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Export scenarios need a dated export source and rate',
      });
    }
  });
export type EstimatorConfigDraft = z.infer<typeof EstimatorConfigDraftSchema>;

/** The export snapshot is stored only for scenarios that use it. */
export function storedSources(
  body: EstimatorConfigDraft,
): Record<string, unknown> {
  const { export: exportSource, ...rest } = body.sourceMetadata;
  return exportSource === null ? rest : { ...rest, export: exportSource };
}
