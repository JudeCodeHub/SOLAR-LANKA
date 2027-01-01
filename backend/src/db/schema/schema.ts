import {
  pgTable,
  varchar,
  timestamp,
  unique,
  check,
  uuid,
  boolean,
  bigint,
  index,
  foreignKey,
  jsonb,
  numeric,
  text,
  integer,
  uniqueIndex,
  date,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const alembicVersion = pgTable('alembic_version', {
  versionNum: varchar('version_num', { length: 32 }).primaryKey().notNull(),
});

export const clerkLifecycleEvents = pgTable('clerk_lifecycle_events', {
  id: varchar({ length: 255 }).primaryKey().notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true, mode: 'string' })
    .defaultNow()
    .notNull(),
});

export const appUsers = pgTable(
  'app_users',
  {
    id: uuid().primaryKey().notNull(),
    clerkSubject: varchar('clerk_subject', { length: 255 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    role: varchar({ length: 32 }).default('customer').notNull(),
    isSuspended: boolean('is_suspended').default(false).notNull(),
    providerState: varchar('provider_state', { length: 16 })
      .default('active')
      .notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    providerEventTimestamp: bigint('provider_event_timestamp', {
      mode: 'number',
    })
      .default(sql`'0'`)
      .notNull(),
  },
  (table) => [
    unique('uq_app_users_clerk_subject').on(table.clerkSubject),
    check(
      'ck_app_users_role',
      sql`(role)::text = ANY ((ARRAY['customer'::character varying, 'platform_admin'::character varying])::text[])`,
    ),
  ],
);

/** Better Auth's own tables, managed by its adapter — not hand-maintained like the rest of this schema. */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_userId_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('account_userId_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const companyMemberships = pgTable(
  'company_memberships',
  {
    id: uuid().primaryKey().notNull(),
    userId: uuid('user_id').notNull(),
    companyId: uuid('company_id').notNull(),
    role: varchar({ length: 32 }).notNull(),
    status: varchar({ length: 16 }).default('active').notNull(),
    mobile: varchar({ length: 16 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_company_memberships_company_id').using(
      'btree',
      table.companyId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'company_memberships_company_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [appUsers.id],
      name: 'company_memberships_user_id_fkey',
    }).onDelete('restrict'),
    unique('uq_company_memberships_user_company').on(
      table.userId,
      table.companyId,
    ),
    check(
      'ck_company_memberships_role',
      sql`(role)::text = ANY ((ARRAY['company_admin'::character varying, 'sales'::character varying, 'technician'::character varying])::text[])`,
    ),
    check(
      'ck_company_memberships_status',
      sql`(status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying])::text[])`,
    ),
  ],
);

export const companies = pgTable(
  'companies',
  {
    id: uuid().primaryKey().notNull(),
    name: varchar({ length: 255 }).notNull(),
    publicationStatus: varchar('publication_status', { length: 16 })
      .default('draft')
      .notNull(),
    supportRepliesAdded: boolean('support_replies_added')
      .default(false)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    serviceDistricts: jsonb('service_districts').default([]).notNull(),
    services: jsonb().default([]).notNull(),
    declaredCredentials: jsonb('declared_credentials').default([]).notNull(),
    description: text(),
    contactEmail: varchar('contact_email', { length: 255 }),
    contactPhone: varchar('contact_phone', { length: 32 }),
    website: varchar({ length: 255 }),
    officeAddress: text('office_address'),
  },
  (table) => [
    index('ix_companies_status_created').using(
      'btree',
      table.publicationStatus.asc().nullsLast().op('text_ops'),
      table.createdAt.asc().nullsLast().op('text_ops'),
      table.id.asc().nullsLast().op('uuid_ops'),
    ),
    index('ix_companies_status_name').using(
      'btree',
      table.publicationStatus.asc().nullsLast().op('uuid_ops'),
      table.name.asc().nullsLast().op('uuid_ops'),
      table.id.asc().nullsLast().op('text_ops'),
    ),
    check('ck_companies_name', sql`length(TRIM(BOTH FROM name)) > 0`),
    check(
      'ck_companies_publication_status',
      sql`(publication_status)::text = ANY ((ARRAY['draft'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])`,
    ),
  ],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid().primaryKey().notNull(),
    actorId: uuid('actor_id').notNull(),
    companyId: uuid('company_id'),
    targetId: uuid('target_id').notNull(),
    action: varchar({ length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_audit_events_company_id').using(
      'btree',
      table.companyId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'audit_events_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'audit_events_company_id_fkey',
    }).onDelete('restrict'),
  ],
);

export const panels = pgTable(
  'panels',
  {
    productId: uuid('product_id').primaryKey().notNull(),
    wattageW: numeric('wattage_w', { precision: 10, scale: 3 }),
    efficiencyPercent: numeric('efficiency_percent', {
      precision: 6,
      scale: 3,
    }),
    cellType: varchar('cell_type', { length: 100 }),
    voltageAtMaxPowerV: numeric('voltage_at_max_power_v', {
      precision: 10,
      scale: 3,
    }),
    openCircuitVoltageV: numeric('open_circuit_voltage_v', {
      precision: 10,
      scale: 3,
    }),
    currentAtMaxPowerA: numeric('current_at_max_power_a', {
      precision: 10,
      scale: 3,
    }),
    shortCircuitCurrentA: numeric('short_circuit_current_a', {
      precision: 10,
      scale: 3,
    }),
    productWarrantyYears: numeric('product_warranty_years', {
      precision: 6,
      scale: 2,
    }),
    performanceWarrantyYears: numeric('performance_warranty_years', {
      precision: 6,
      scale: 2,
    }),
    warrantyDetails: text('warranty_details'),
    countryOfManufacture: varchar('country_of_manufacture', { length: 100 }),
  },
  (table) => [
    index('ix_panels_efficiency_percent').using(
      'btree',
      table.efficiencyPercent.asc().nullsLast().op('numeric_ops'),
    ),
    index('ix_panels_wattage_w').using(
      'btree',
      table.wattageW.asc().nullsLast().op('numeric_ops'),
    ),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'panels_product_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_panels_efficiency',
      sql`(efficiency_percent > (0)::numeric) AND (efficiency_percent <= (100)::numeric)`,
    ),
    check('ck_panels_imp', sql`current_at_max_power_a > (0)::numeric`),
    check('ck_panels_isc', sql`short_circuit_current_a > (0)::numeric`),
    check(
      'ck_panels_performance_warranty',
      sql`performance_warranty_years >= (0)::numeric`,
    ),
    check(
      'ck_panels_product_warranty',
      sql`product_warranty_years >= (0)::numeric`,
    ),
    check('ck_panels_vmp', sql`voltage_at_max_power_v > (0)::numeric`),
    check('ck_panels_voc', sql`open_circuit_voltage_v > (0)::numeric`),
    check('ck_panels_wattage', sql`wattage_w > (0)::numeric`),
  ],
);

export const inverters = pgTable(
  'inverters',
  {
    productId: uuid('product_id').primaryKey().notNull(),
    category: varchar({ length: 16 }),
    capacityKw: numeric('capacity_kw', { precision: 10, scale: 3 }),
    mpptCount: integer('mppt_count'),
    connectivity: jsonb(),
    warrantyYears: numeric('warranty_years', { precision: 6, scale: 2 }),
    warrantyDetails: text('warranty_details'),
    compatibilityNotes: text('compatibility_notes'),
    compatibilitySourceUrl: text('compatibility_source_url'),
    manualUrls: jsonb('manual_urls'),
    manufacturerDocumentUrls: jsonb('manufacturer_document_urls'),
    errorCodeReferenceUrls: jsonb('error_code_reference_urls'),
  },
  (table) => [
    index('ix_inverters_category_capacity').using(
      'btree',
      table.category.asc().nullsLast().op('numeric_ops'),
      table.capacityKw.asc().nullsLast().op('numeric_ops'),
    ),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'inverters_product_id_fkey',
    }).onDelete('restrict'),
    check('ck_inverters_capacity', sql`capacity_kw > (0)::numeric`),
    check(
      'ck_inverters_category',
      sql`(category)::text = ANY ((ARRAY['on_grid'::character varying, 'off_grid'::character varying, 'hybrid'::character varying])::text[])`,
    ),
    check(
      'ck_inverters_compatibility_source',
      sql`(compatibility_notes IS NULL) OR ((compatibility_source_url IS NOT NULL) AND (length(TRIM(BOTH FROM compatibility_source_url)) > 0))`,
    ),
    check('ck_inverters_mppt_count', sql`mppt_count >= 0`),
    check('ck_inverters_warranty', sql`warranty_years >= (0)::numeric`),
  ],
);

export const productSources = pgTable(
  'product_sources',
  {
    id: uuid().primaryKey().notNull(),
    productId: uuid('product_id').notNull(),
    sourceUrl: text('source_url').notNull(),
    sourceTitle: text('source_title'),
    specifications: jsonb().notNull(),
    retrievedAt: timestamp('retrieved_at', {
      withTimezone: true,
      mode: 'string',
    }).notNull(),
    verifiedAt: timestamp('verified_at', {
      withTimezone: true,
      mode: 'string',
    }),
  },
  (table) => [
    index('ix_product_sources_product_id').using(
      'btree',
      table.productId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'product_sources_product_id_fkey',
    }).onDelete('restrict'),
    check('ck_product_sources_dates', sql`verified_at >= retrieved_at`),
    check(
      'ck_product_sources_specifications',
      sql`(jsonb_typeof(specifications) = 'object'::text) AND (specifications <> '{}'::jsonb)`,
    ),
    check(
      'ck_product_sources_url',
      sql`length(TRIM(BOTH FROM source_url)) > 0`,
    ),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid().primaryKey().notNull(),
    provider: varchar({ length: 32 }).notNull(),
    providerFileId: varchar('provider_file_id', { length: 255 }).notNull(),
    ownerUserId: uuid('owner_user_id').notNull(),
    category: varchar({ length: 32 }).notNull(),
    parentKind: varchar('parent_kind', { length: 32 }).notNull(),
    parentId: uuid('parent_id').notNull(),
    visibility: varchar({ length: 16 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    publicUrl: text('public_url'),
  },
  (table) => [
    index('ix_media_assets_owner_user_id').using(
      'btree',
      table.ownerUserId.asc().nullsLast().op('uuid_ops'),
    ),
    index('ix_media_assets_parent').using(
      'btree',
      table.parentKind.asc().nullsLast().op('uuid_ops'),
      table.parentId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.ownerUserId],
      foreignColumns: [appUsers.id],
      name: 'media_assets_owner_user_id_fkey',
    }).onDelete('restrict'),
    unique('uq_media_assets_provider_file').on(
      table.provider,
      table.providerFileId,
    ),
    check(
      'ck_media_assets_category_parent',
      sql`(((category)::text = ANY ((ARRAY['product_image'::character varying, 'product_datasheet'::character varying])::text[])) AND ((parent_kind)::text = 'product'::text)) OR (((category)::text = ANY ((ARRAY['company_logo'::character varying, 'company_credential_document'::character varying, 'promotion_image'::character varying])::text[])) AND ((parent_kind)::text = 'company'::text)) OR (((category)::text = ANY ((ARRAY['installation_gallery'::character varying, 'installation_evidence'::character varying])::text[])) AND ((parent_kind)::text = 'installation'::text)) OR (((category)::text = 'quotation_document'::text) AND ((parent_kind)::text = 'quotation_revision'::text)) OR (((category)::text = 'support_evidence'::text) AND ((parent_kind)::text = 'support_case'::text))`,
    ),
    check(
      'ck_media_assets_category_visibility',
      sql`(((category)::text = ANY ((ARRAY['product_image'::character varying, 'company_logo'::character varying, 'installation_gallery'::character varying, 'product_datasheet'::character varying, 'promotion_image'::character varying])::text[])) AND ((visibility)::text = 'public'::text)) OR (((category)::text = ANY ((ARRAY['company_credential_document'::character varying, 'quotation_document'::character varying, 'installation_evidence'::character varying, 'support_evidence'::character varying])::text[])) AND ((visibility)::text = 'private'::text))`,
    ),
    check(
      'ck_media_assets_provider',
      sql`length(TRIM(BOTH FROM provider)) > 0`,
    ),
    check(
      'ck_media_assets_provider_file_id',
      sql`length(TRIM(BOTH FROM provider_file_id)) > 0`,
    ),
    check(
      'ck_media_assets_public_url',
      sql`((visibility)::text = 'public'::text) OR (public_url IS NULL)`,
    ),
  ],
);

export const savedEstimates = pgTable(
  'saved_estimates',
  {
    id: uuid().primaryKey().notNull(),
    userId: uuid('user_id').notNull(),
    configVersionId: uuid('config_version_id').notNull(),
    inputSnapshot: jsonb('input_snapshot').notNull(),
    configurationSnapshot: jsonb('configuration_snapshot').notNull(),
    resultSnapshot: jsonb('result_snapshot').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_saved_estimates_user_id').using(
      'btree',
      table.userId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.configVersionId],
      foreignColumns: [estimatorConfigVersions.id],
      name: 'saved_estimates_config_version_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [appUsers.id],
      name: 'saved_estimates_user_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_saved_estimates_configuration',
      sql`(jsonb_typeof(configuration_snapshot) = 'object'::text) AND (configuration_snapshot ?& ARRAY['assumptions'::text, 'source_metadata'::text, 'scenario'::text, 'version'::text, 'published_at'::text])`,
    ),
    check(
      'ck_saved_estimates_inputs',
      sql`(jsonb_typeof(input_snapshot) = 'object'::text) AND (input_snapshot <> '{}'::jsonb)`,
    ),
    check(
      'ck_saved_estimates_result',
      sql`(jsonb_typeof(result_snapshot) = 'object'::text) AND (result_snapshot ?& ARRAY['sizing'::text, 'financial'::text, 'sources'::text])`,
    ),
  ],
);

export const requestDeliveries = pgTable(
  'request_deliveries',
  {
    id: uuid().primaryKey().notNull(),
    requestId: uuid('request_id').notNull(),
    companyId: uuid('company_id').notNull(),
    status: varchar({ length: 16 }).default('submitted').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    viewedAt: timestamp('viewed_at', { withTimezone: true, mode: 'string' }),
  },
  (table) => [
    index('ix_request_deliveries_company_status').using(
      'btree',
      table.companyId.asc().nullsLast().op('text_ops'),
      table.status.asc().nullsLast().op('text_ops'),
    ),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'request_deliveries_company_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.requestId],
      foreignColumns: [quotationRequests.id],
      name: 'request_deliveries_request_id_fkey',
    }).onDelete('restrict'),
    unique('uq_request_delivery_company').on(table.requestId, table.companyId),
    check(
      'ck_request_deliveries_status',
      sql`(status)::text = ANY ((ARRAY['submitted'::character varying, 'viewed'::character varying, 'responding'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[])`,
    ),
  ],
);

export const quotationRequests = pgTable(
  'quotation_requests',
  {
    id: uuid().primaryKey().notNull(),
    customerId: uuid('customer_id').notNull(),
    savedEstimateId: uuid('saved_estimate_id'),
    requirements: jsonb().notNull(),
    status: varchar({ length: 16 }).default('submitted').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    idempotencyKey: uuid('idempotency_key'),
    submissionFingerprint: varchar('submission_fingerprint', { length: 64 }),
    submissionResponse: jsonb('submission_response'),
  },
  (table) => [
    index('ix_quotation_requests_customer_id').using(
      'btree',
      table.customerId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.customerId],
      foreignColumns: [appUsers.id],
      name: 'quotation_requests_customer_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.savedEstimateId],
      foreignColumns: [savedEstimates.id],
      name: 'quotation_requests_saved_estimate_id_fkey',
    }).onDelete('restrict'),
    unique('uq_quotation_request_customer_key').on(
      table.customerId,
      table.idempotencyKey,
    ),
    check(
      'ck_quotation_request_idempotency',
      sql`((idempotency_key IS NULL) AND (submission_fingerprint IS NULL) AND (submission_response IS NULL)) OR ((idempotency_key IS NOT NULL) AND ((submission_fingerprint)::text ~ '^[0-9a-f]{64}$'::text) AND (jsonb_typeof(submission_response) = 'object'::text))`,
    ),
    check(
      'ck_quotation_requests_requirements',
      sql`(jsonb_typeof(requirements) = 'object'::text) AND (requirements <> '{}'::jsonb)`,
    ),
    check(
      'ck_quotation_requests_status',
      sql`(status)::text = ANY ((ARRAY['submitted'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[])`,
    ),
  ],
);

export const requestDeliveryNotes = pgTable(
  'request_delivery_notes',
  {
    id: uuid().primaryKey().notNull(),
    deliveryId: uuid('delivery_id').notNull(),
    authorId: uuid('author_id').notNull(),
    body: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_request_delivery_notes_order').using(
      'btree',
      table.deliveryId.asc().nullsLast().op('uuid_ops'),
      table.createdAt.asc().nullsLast().op('timestamptz_ops'),
      table.id.asc().nullsLast().op('timestamptz_ops'),
    ),
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [appUsers.id],
      name: 'request_delivery_notes_author_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.deliveryId],
      foreignColumns: [requestDeliveries.id],
      name: 'request_delivery_notes_delivery_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_request_delivery_notes_body',
      sql`(length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000)`,
    ),
  ],
);

export const quotations = pgTable(
  'quotations',
  {
    id: uuid().primaryKey().notNull(),
    deliveryId: uuid('delivery_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.deliveryId],
      foreignColumns: [requestDeliveries.id],
      name: 'quotations_delivery_id_fkey',
    }).onDelete('restrict'),
    unique('uq_quotations_delivery').on(table.deliveryId),
  ],
);

export const quotationLineItems = pgTable(
  'quotation_line_items',
  {
    id: uuid().primaryKey().notNull(),
    revisionId: uuid('revision_id').notNull(),
    position: integer().notNull(),
    description: text().notNull(),
    quantity: numeric({ precision: 12, scale: 3 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 2 }).notNull(),
    lineTotal: numeric('line_total', { precision: 18, scale: 2 }),
    kind: varchar({ length: 16 }).default('charge').notNull(),
    productId: uuid('product_id'),
    productSnapshot: jsonb('product_snapshot'),
  },
  (table) => [
    index('ix_quotation_line_items_revision').using(
      'btree',
      table.revisionId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'fk_quotation_line_items_product',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.revisionId],
      foreignColumns: [quotationRevisions.id],
      name: 'quotation_line_items_revision_id_fkey',
    }).onDelete('restrict'),
    unique('uq_quotation_line_position').on(table.revisionId, table.position),
    check(
      'ck_quotation_line_kind_product',
      sql`(((kind)::text = 'equipment'::text) AND (product_id IS NOT NULL)) OR (((kind)::text = 'charge'::text) AND (product_id IS NULL))`,
    ),
    check('ck_quotation_line_position', sql`"position" > 0`),
    check('ck_quotation_line_quantity', sql`quantity > (0)::numeric`),
    check('ck_quotation_line_total', sql`line_total >= (0)::numeric`),
    check('ck_quotation_line_unit_price', sql`unit_price >= (0)::numeric`),
  ],
);

export const installations = pgTable(
  'installations',
  {
    id: uuid().primaryKey().notNull(),
    acceptedRevisionId: uuid('accepted_revision_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    cancelledAt: timestamp('cancelled_at', {
      withTimezone: true,
      mode: 'string',
    }),
    cancelledBy: uuid('cancelled_by'),
  },
  (table) => [
    foreignKey({
      columns: [table.acceptedRevisionId],
      foreignColumns: [quotationRevisions.id],
      name: 'installations_accepted_revision_id_fkey',
    }).onDelete('restrict'),
    unique('uq_installations_accepted_revision').on(table.acceptedRevisionId),
  ],
);

export const quotationRevisions = pgTable(
  'quotation_revisions',
  {
    id: uuid().primaryKey().notNull(),
    quotationId: uuid('quotation_id').notNull(),
    revisionNumber: integer('revision_number').notNull(),
    status: varchar({ length: 16 }).notNull(),
    currency: varchar({ length: 3 }).notNull(),
    subtotal: numeric({ precision: 18, scale: 2 }),
    discount: numeric({ precision: 18, scale: 2 }),
    tax: numeric({ precision: 18, scale: 2 }),
    total: numeric({ precision: 18, scale: 2 }),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'string' }),
    validUntil: timestamp('valid_until', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    discountKind: varchar('discount_kind', { length: 8 })
      .default('none')
      .notNull(),
    discountValue: numeric('discount_value', { precision: 18, scale: 2 })
      .default('0.00')
      .notNull(),
    taxRatePercent: numeric('tax_rate_percent', { precision: 5, scale: 2 })
      .default('0.00')
      .notNull(),
    capacityKwp: numeric('capacity_kwp', { precision: 10, scale: 3 }),
    warrantyTerms: text('warranty_terms'),
    exclusions: text(),
    validityDays: integer('validity_days'),
    notes: text(),
    advancePercent: numeric('advance_percent', {
      precision: 5,
      scale: 2,
    }).default('50'),
    requestId: uuid('request_id').notNull(),
  },
  (table) => [
    index('ix_quotation_revisions_quotation_created').using(
      'btree',
      table.quotationId.asc().nullsLast().op('timestamptz_ops'),
      table.createdAt.asc().nullsLast().op('uuid_ops'),
    ),
    uniqueIndex('uq_quotation_revisions_one_accepted_request')
      .using('btree', table.requestId.asc().nullsLast().op('uuid_ops'))
      .where(sql`((status)::text = 'accepted'::text)`),
    foreignKey({
      columns: [table.requestId],
      foreignColumns: [quotationRequests.id],
      name: 'fk_quotation_revisions_request',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.quotationId],
      foreignColumns: [quotations.id],
      name: 'quotation_revisions_quotation_id_fkey',
    }).onDelete('restrict'),
    unique('uq_quotation_revision_number').on(
      table.quotationId,
      table.revisionNumber,
    ),
    check('ck_quotation_capacity_kwp', sql`capacity_kwp > (0)::numeric`),
    check(
      'ck_quotation_discount_kind',
      sql`(discount_kind)::text = ANY ((ARRAY['none'::character varying, 'fixed'::character varying, 'percent'::character varying])::text[])`,
    ),
    check('ck_quotation_discount_value', sql`discount_value >= (0)::numeric`),
    check(
      'ck_quotation_exclusions',
      sql`(length(TRIM(BOTH FROM exclusions)) >= 1) AND (length(TRIM(BOTH FROM exclusions)) <= 2000)`,
    ),
    check('ck_quotation_notes', sql`length(notes) <= 4000`),
    check('ck_quotation_revision_number', sql`revision_number > 0`),
    check(
      'ck_quotation_revision_status',
      sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'sent'::character varying, 'revised'::character varying, 'accepted'::character varying, 'declined'::character varying, 'expired'::character varying, 'withdrawn'::character varying])::text[])`,
    ),
    check(
      'ck_quotation_revision_validity',
      sql`((sent_at IS NULL) AND (valid_until IS NULL)) OR ((sent_at IS NOT NULL) AND (valid_until > sent_at) AND (valid_until <= (sent_at + '90 days'::interval)))`,
    ),
    check(
      'ck_quotation_tax_rate',
      sql`(tax_rate_percent >= (0)::numeric) AND (tax_rate_percent <= (100)::numeric)`,
    ),
    check(
      'ck_quotation_validity_days',
      sql`(validity_days >= 1) AND (validity_days <= 90)`,
    ),
    check(
      'ck_quotation_warranty_terms',
      sql`(length(TRIM(BOTH FROM warranty_terms)) >= 1) AND (length(TRIM(BOTH FROM warranty_terms)) <= 2000)`,
    ),
  ],
);

export const installationMilestones = pgTable(
  'installation_milestones',
  {
    id: uuid().primaryKey().notNull(),
    installationId: uuid('installation_id').notNull(),
    position: integer().notNull(),
    kind: varchar({ length: 32 }).notNull(),
    status: varchar({ length: 16 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    evidenceRefs: jsonb('evidence_refs').default([]).notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.installationId],
      foreignColumns: [installations.id],
      name: 'installation_milestones_installation_id_fkey',
    }).onDelete('restrict'),
    unique('uq_installation_milestone_position').on(
      table.installationId,
      table.position,
    ),
    unique('uq_installation_milestone_kind').on(
      table.installationId,
      table.kind,
    ),
    check(
      'ck_installation_milestones_position',
      sql`("position" >= 1) AND ("position" <= 8)`,
    ),
    check(
      'ck_installation_milestones_status',
      sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying])::text[])`,
    ),
  ],
);

export const installationMilestoneEvents = pgTable(
  'installation_milestone_events',
  {
    id: uuid().primaryKey().notNull(),
    milestoneId: uuid('milestone_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    fromStatus: varchar('from_status', { length: 16 }).notNull(),
    toStatus: varchar('to_status', { length: 16 }).notNull(),
    reason: text(),
    delayUntil: timestamp('delay_until', {
      withTimezone: true,
      mode: 'string',
    }),
    nextAction: text('next_action'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_installation_milestone_events_milestone_id').using(
      'btree',
      table.milestoneId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'installation_milestone_events_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.milestoneId],
      foreignColumns: [installationMilestones.id],
      name: 'installation_milestone_events_milestone_id_fkey',
    }).onDelete('restrict'),
  ],
);

export const installationInternalNotes = pgTable(
  'installation_internal_notes',
  {
    id: uuid().primaryKey().notNull(),
    installationId: uuid('installation_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    body: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_installation_internal_notes_installation').using(
      'btree',
      table.installationId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'installation_internal_notes_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.installationId],
      foreignColumns: [installations.id],
      name: 'installation_internal_notes_installation_id_fkey',
    }).onDelete('restrict'),
  ],
);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid().primaryKey().notNull(),
    eventKey: varchar('event_key', { length: 200 }).notNull(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    aggregateKind: varchar('aggregate_kind', { length: 64 }).notNull(),
    aggregateId: uuid('aggregate_id').notNull(),
    payload: jsonb().notNull(),
    status: varchar({ length: 16 }).default('pending').notNull(),
    attempts: integer().default(0).notNull(),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    processedAt: timestamp('processed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    dispatchedAt: timestamp('dispatched_at', {
      withTimezone: true,
      mode: 'string',
    }),
  },
  (table) => [
    index('ix_outbox_events_status_created').using(
      'btree',
      table.status.asc().nullsLast().op('text_ops'),
      table.createdAt.asc().nullsLast().op('text_ops'),
    ),
    unique('uq_outbox_events_event_key').on(table.eventKey),
    check('ck_outbox_events_attempts', sql`attempts >= 0`),
    check(
      'ck_outbox_events_status',
      sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'delivered'::character varying, 'failed'::character varying])::text[])`,
    ),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().notNull(),
    recipientId: uuid('recipient_id').notNull(),
    kind: varchar({ length: 64 }).notNull(),
    title: varchar({ length: 200 }).notNull(),
    body: text().notNull(),
    targetKind: varchar('target_kind', { length: 64 }),
    targetId: uuid('target_id'),
    readAt: timestamp('read_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    dedupeKey: varchar('dedupe_key', { length: 255 }),
    targetApps: text('target_apps').array().default([]).notNull(),
  },
  (table) => [
    index('ix_notifications_recipient_created').using(
      'btree',
      table.recipientId.asc().nullsLast().op('timestamptz_ops'),
      table.createdAt.asc().nullsLast().op('timestamptz_ops'),
      table.id.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.recipientId],
      foreignColumns: [appUsers.id],
      name: 'notifications_recipient_id_fkey',
    }).onDelete('restrict'),
    unique('uq_notifications_dedupe_key').on(table.dedupeKey),
  ],
);

export const companyReviews = pgTable(
  'company_reviews',
  {
    id: uuid().primaryKey().notNull(),
    companyId: uuid('company_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    outcome: varchar({ length: 24 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_company_reviews_company_id').using(
      'btree',
      table.companyId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'company_reviews_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'company_reviews_company_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_company_reviews_outcome',
      sql`(outcome)::text = ANY ((ARRAY['submitted'::character varying, 'approved'::character varying, 'rejected'::character varying, 'returned_to_draft'::character varying])::text[])`,
    ),
  ],
);

export const estimatorConfigVersions = pgTable(
  'estimator_config_versions',
  {
    id: uuid().primaryKey().notNull(),
    scenario: varchar({ length: 64 }).notNull(),
    version: integer().notNull(),
    status: varchar({ length: 16 }).notNull(),
    assumptions: jsonb().notNull(),
    sourceMetadata: jsonb('source_metadata').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    publishedAt: timestamp('published_at', {
      withTimezone: true,
      mode: 'string',
    }),
    isArchived: boolean('is_archived').default(false).notNull(),
  },
  (table) => [
    unique('uq_estimator_config_scenario_version').on(
      table.scenario,
      table.version,
    ),
    check(
      'ck_estimator_config_assumptions',
      sql`(jsonb_typeof(assumptions) = 'object'::text) AND (assumptions <> '{}'::jsonb)`,
    ),
    check(
      'ck_estimator_config_publication',
      sql`(((status)::text = 'draft'::text) AND (published_at IS NULL)) OR (((status)::text = 'published'::text) AND (published_at IS NOT NULL))`,
    ),
    check(
      'ck_estimator_config_sources',
      sql`(jsonb_typeof(source_metadata) = 'object'::text) AND (source_metadata ?& ARRAY['yield'::text, 'tariff'::text, 'cost'::text]) AND (jsonb_typeof((source_metadata -> 'yield'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'tariff'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'cost'::text)) = 'object'::text)`,
    ),
    check(
      'ck_estimator_config_status',
      sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying])::text[])`,
    ),
    check('ck_estimator_config_version_positive', sql`version > 0`),
  ],
);

export const installationAssignments = pgTable(
  'installation_assignments',
  {
    id: uuid().primaryKey().notNull(),
    installationId: uuid('installation_id').notNull(),
    technicianId: uuid('technician_id').notNull(),
    assignedBy: uuid('assigned_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_installation_assignments_installation_id').using(
      'btree',
      table.installationId.asc().nullsLast().op('uuid_ops'),
    ),
    index('ix_installation_assignments_technician_id').using(
      'btree',
      table.technicianId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.assignedBy],
      foreignColumns: [appUsers.id],
      name: 'installation_assignments_assigned_by_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.installationId],
      foreignColumns: [installations.id],
      name: 'installation_assignments_installation_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.technicianId],
      foreignColumns: [appUsers.id],
      name: 'installation_assignments_technician_id_fkey',
    }).onDelete('restrict'),
    unique('uq_installation_assignments_pair').on(
      table.installationId,
      table.technicianId,
    ),
  ],
);

export const siteVisitHelpers = pgTable(
  'site_visit_helpers',
  {
    visitId: uuid('visit_id')
      .notNull()
      .references(() => siteVisits.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => appUsers.id, { onDelete: 'restrict' }),
  },
  (table) => [primaryKey({ columns: [table.visitId, table.technicianId] })],
);

export const siteVisitSlots = pgTable(
  'site_visit_slots',
  {
    id: uuid().primaryKey().notNull(),
    visitId: uuid('visit_id').notNull(),
    position: integer().notNull(),
    startsAt: timestamp('starts_at', {
      withTimezone: true,
      mode: 'string',
    }).notNull(),
    endsAt: timestamp('ends_at', {
      withTimezone: true,
      mode: 'string',
    }).notNull(),
    kind: varchar({ length: 16 }).notNull(),
  },
  (table) => [
    index('ix_site_visit_slots_visit_id').using(
      'btree',
      table.visitId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.visitId],
      foreignColumns: [siteVisits.id],
      name: 'site_visit_slots_visit_id_fkey',
    }).onDelete('restrict'),
    unique('uq_site_visit_slots_position').on(
      table.visitId,
      table.position,
      table.kind,
    ),
    check(
      'ck_site_visit_slots_kind',
      sql`(kind)::text = ANY ((ARRAY['preferred'::character varying, 'proposed'::character varying])::text[])`,
    ),
    check('ck_site_visit_slots_order', sql`ends_at > starts_at`),
    check(
      'ck_site_visit_slots_position',
      sql`("position" >= 1) AND ("position" <= 3)`,
    ),
  ],
);

export const siteVisitEvents = pgTable(
  'site_visit_events',
  {
    id: uuid().primaryKey().notNull(),
    visitId: uuid('visit_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    action: varchar({ length: 32 }).notNull(),
    fromStatus: varchar('from_status', { length: 24 }),
    toStatus: varchar('to_status', { length: 24 }).notNull(),
    reason: text(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_site_visit_events_visit_id').using(
      'btree',
      table.visitId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'site_visit_events_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.visitId],
      foreignColumns: [siteVisits.id],
      name: 'site_visit_events_visit_id_fkey',
    }).onDelete('restrict'),
  ],
);

export const siteVisits = pgTable(
  'site_visits',
  {
    id: uuid().primaryKey().notNull(),
    installationId: uuid('installation_id').notNull(),
    supportCaseId: uuid('support_case_id'),
    requestedBy: uuid('requested_by').notNull(),
    status: varchar({ length: 24 }).notNull(),
    timezone: varchar({ length: 64 }).notNull(),
    note: text(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    technicianId: uuid('technician_id'),
    confirmedStartsAt: timestamp('confirmed_starts_at', {
      withTimezone: true,
      mode: 'string',
    }),
    confirmedEndsAt: timestamp('confirmed_ends_at', {
      withTimezone: true,
      mode: 'string',
    }),
    completedAt: timestamp('completed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    completedBy: uuid('completed_by'),
    completionSummary: text('completion_summary'),
    purpose: varchar({ length: 16 }).default('survey').notNull(),
    outcome: varchar({ length: 24 }),
    // What a finished repair is charged.
    charge: numeric({ precision: 18, scale: 2 }),
    includesInstallation: boolean('includes_installation')
      .default(false)
      .notNull(),
  },
  (table) => [
    index('ix_site_visits_installation_id').using(
      'btree',
      table.installationId.asc().nullsLast().op('uuid_ops'),
    ),
    uniqueIndex('uq_site_visits_one_open')
      .using('btree', table.installationId.asc().nullsLast().op('uuid_ops'))
      .where(
        sql`((status)::text = ANY ((ARRAY['requested'::character varying, 'alternatives_offered'::character varying])::text[]))`,
      ),
    foreignKey({
      columns: [table.completedBy],
      foreignColumns: [appUsers.id],
      name: 'fk_site_visits_completed_by',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.technicianId],
      foreignColumns: [appUsers.id],
      name: 'fk_site_visits_technician',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.installationId],
      foreignColumns: [installations.id],
      name: 'site_visits_installation_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.requestedBy],
      foreignColumns: [appUsers.id],
      name: 'site_visits_requested_by_fkey',
    }).onDelete('restrict'),
    check(
      'ck_site_visits_completion',
      sql`((status)::text = 'completed'::text) = ((completed_at IS NOT NULL) AND (completed_by IS NOT NULL))`,
    ),
    check(
      'ck_site_visits_status',
      sql`(status)::text = ANY ((ARRAY['confirmed'::character varying, 'cancelled'::character varying, 'completed'::character varying])::text[])`,
    ),
  ],
);

export const siteVisitNotes = pgTable(
  'site_visit_notes',
  {
    id: uuid().primaryKey().notNull(),
    visitId: uuid('visit_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    body: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_site_visit_notes_visit_id').using(
      'btree',
      table.visitId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'site_visit_notes_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.visitId],
      foreignColumns: [siteVisits.id],
      name: 'site_visit_notes_visit_id_fkey',
    }).onDelete('restrict'),
  ],
);

export const siteVisitEvidence = pgTable(
  'site_visit_evidence',
  {
    id: uuid().primaryKey().notNull(),
    visitId: uuid('visit_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_site_visit_evidence_visit_id').using(
      'btree',
      table.visitId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'site_visit_evidence_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.assetId],
      foreignColumns: [mediaAssets.id],
      name: 'site_visit_evidence_asset_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.visitId],
      foreignColumns: [siteVisits.id],
      name: 'site_visit_evidence_visit_id_fkey',
    }).onDelete('restrict'),
    unique('uq_site_visit_evidence_asset').on(table.assetId),
  ],
);

export const troubleshootingReferences = pgTable(
  'troubleshooting_references',
  {
    id: uuid().primaryKey().notNull(),
    productId: uuid('product_id').notNull(),
    code: varchar({ length: 64 }),
    title: varchar({ length: 200 }).notNull(),
    steps: jsonb().notNull(),
    safetyLevel: varchar('safety_level', { length: 24 }).notNull(),
    hazardWarning: text('hazard_warning'),
    sourceTitle: varchar('source_title', { length: 300 }).notNull(),
    sourceUrl: text('source_url').notNull(),
    sourcePage: varchar('source_page', { length: 64 }),
    verifiedOn: timestamp('verified_on', {
      withTimezone: true,
      mode: 'string',
    }),
    isSample: boolean('is_sample').notNull(),
    status: varchar({ length: 16 }).notNull(),
    createdBy: uuid('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_troubleshooting_product_status').using(
      'btree',
      table.productId.asc().nullsLast().op('text_ops'),
      table.status.asc().nullsLast().op('text_ops'),
    ),
    foreignKey({
      columns: [table.createdBy],
      foreignColumns: [appUsers.id],
      name: 'troubleshooting_references_created_by_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'troubleshooting_references_product_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_troubleshooting_hazard_warning',
      sql`((safety_level)::text <> 'hazard'::text) OR (length(TRIM(BOTH FROM COALESCE(hazard_warning, ''::text))) > 0)`,
    ),
    check(
      'ck_troubleshooting_published_sourced',
      sql`((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM source_url)) > 0) AND (verified_on IS NOT NULL) AND (length(TRIM(BOTH FROM source_title)) > 0))`,
    ),
    check(
      'ck_troubleshooting_safety',
      sql`(safety_level)::text = ANY ((ARRAY['safe_observation'::character varying, 'hazard'::character varying])::text[])`,
    ),
    check(
      'ck_troubleshooting_status',
      sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[])`,
    ),
    check(
      'ck_troubleshooting_steps',
      sql`(jsonb_typeof(steps) = 'array'::text) AND ((jsonb_array_length(steps) >= 1) AND (jsonb_array_length(steps) <= 10))`,
    ),
  ],
);

export const supportCases = pgTable(
  'support_cases',
  {
    id: uuid().primaryKey().notNull(),
    customerId: uuid('customer_id').notNull(),
    companyId: uuid('company_id').notNull(),
    installationId: uuid('installation_id').notNull(),
    productId: uuid('product_id'),
    symptom: text().notNull(),
    observedCode: varchar('observed_code', { length: 64 }),
    unsafeNow: boolean('unsafe_now').notNull(),
    openedBy: uuid('opened_by'),
    status: varchar({ length: 16 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_support_cases_company_status').using(
      'btree',
      table.companyId.asc().nullsLast().op('text_ops'),
      table.status.asc().nullsLast().op('text_ops'),
    ),
    index('ix_support_cases_customer_id').using(
      'btree',
      table.customerId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'support_cases_company_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.customerId],
      foreignColumns: [appUsers.id],
      name: 'support_cases_customer_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.installationId],
      foreignColumns: [installations.id],
      name: 'support_cases_installation_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'support_cases_product_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_support_status',
      sql`(status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'resolved'::character varying, 'closed'::character varying])::text[])`,
    ),
    check('ck_support_symptom', sql`length(TRIM(BOTH FROM symptom)) > 0`),
  ],
);

export const supportCaseAttachments = pgTable(
  'support_case_attachments',
  {
    id: uuid().primaryKey().notNull(),
    caseId: uuid('case_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_support_case_attachments_case_id').using(
      'btree',
      table.caseId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.assetId],
      foreignColumns: [mediaAssets.id],
      name: 'support_case_attachments_asset_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.caseId],
      foreignColumns: [supportCases.id],
      name: 'support_case_attachments_case_id_fkey',
    }).onDelete('restrict'),
    unique('uq_support_attachment_asset').on(table.assetId),
  ],
);

export const supportCaseAssignments = pgTable(
  'support_case_assignments',
  {
    id: uuid().primaryKey().notNull(),
    caseId: uuid('case_id').notNull(),
    technicianId: uuid('technician_id').notNull(),
    assignedBy: uuid('assigned_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_support_case_assignments_case_id').using(
      'btree',
      table.caseId.asc().nullsLast().op('uuid_ops'),
    ),
    index('ix_support_case_assignments_technician_id').using(
      'btree',
      table.technicianId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.assignedBy],
      foreignColumns: [appUsers.id],
      name: 'support_case_assignments_assigned_by_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.caseId],
      foreignColumns: [supportCases.id],
      name: 'support_case_assignments_case_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.technicianId],
      foreignColumns: [appUsers.id],
      name: 'support_case_assignments_technician_id_fkey',
    }).onDelete('restrict'),
    unique('uq_support_assignment_pair').on(table.caseId, table.technicianId),
  ],
);

export const supportCaseUpdates = pgTable(
  'support_case_updates',
  {
    id: uuid().primaryKey().notNull(),
    caseId: uuid('case_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    actorRole: varchar('actor_role', { length: 16 }).notNull(),
    kind: varchar({ length: 16 }).notNull(),
    fromStatus: varchar('from_status', { length: 16 }),
    toStatus: varchar('to_status', { length: 16 }),
    body: text(),
    shared: boolean().notNull(),
    subjectId: uuid('subject_id'),
    idempotencyKey: uuid('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    index('ix_support_case_updates_case_id').using(
      'btree',
      table.caseId.asc().nullsLast().op('uuid_ops'),
    ),
    uniqueIndex('uq_support_update_idempotency')
      .using(
        'btree',
        table.caseId.asc().nullsLast().op('uuid_ops'),
        table.actorId.asc().nullsLast().op('uuid_ops'),
        table.idempotencyKey.asc().nullsLast().op('uuid_ops'),
      )
      .where(sql`(idempotency_key IS NOT NULL)`),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [appUsers.id],
      name: 'support_case_updates_actor_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.caseId],
      foreignColumns: [supportCases.id],
      name: 'support_case_updates_case_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.subjectId],
      foreignColumns: [appUsers.id],
      name: 'support_case_updates_subject_id_fkey',
    }).onDelete('restrict'),
    check(
      'ck_support_update_kind',
      sql`(kind)::text = ANY ((ARRAY['message'::character varying, 'status'::character varying, 'assigned'::character varying, 'unassigned'::character varying])::text[])`,
    ),
    check(
      'ck_support_update_role',
      sql`(actor_role)::text = ANY ((ARRAY['customer'::character varying, 'staff'::character varying, 'technician'::character varying])::text[])`,
    ),
  ],
);

export const educationCategories = pgTable(
  'education_categories',
  {
    id: uuid().primaryKey().notNull(),
    slug: varchar({ length: 80 }).notNull(),
    name: varchar({ length: 100 }).notNull(),
    description: varchar({ length: 500 }),
    position: integer().notNull(),
  },
  (table) => [
    unique('uq_education_categories_slug').on(table.slug),
    check(
      'ck_education_categories_name',
      sql`length(TRIM(BOTH FROM name)) > 0`,
    ),
    check(
      'ck_education_categories_slug',
      sql`(slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text`,
    ),
  ],
);

export const articles = pgTable(
  'articles',
  {
    id: uuid().primaryKey().notNull(),
    categoryId: uuid('category_id').notNull(),
    slug: varchar({ length: 80 }).notNull(),
    title: varchar({ length: 200 }).notNull(),
    summary: varchar({ length: 500 }).notNull(),
    body: text().notNull(),
    language: varchar({ length: 8 }).notNull(),
    status: varchar({ length: 16 }).notNull(),
    authorId: uuid('author_id').notNull(),
    publishedAt: timestamp('published_at', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    // A generated tsvector column backs full-text search here; neither Drizzle nor Prisma can
    // model that type, so it's left off this schema. The column and its index still exist and
    // work in Postgres — querying it needs a raw sql`` fragment when that feature is ported.
    reviewerId: uuid('reviewer_id'),
    reviewedOn: date('reviewed_on'),
    sources: jsonb().default([]).notNull(),
    timeSensitive: boolean('time_sensitive').default(false).notNull(),
    validAsOf: date('valid_as_of'),
    reviewBy: date('review_by'),
    isSample: boolean('is_sample').default(true).notNull(),
  },
  (table) => [
    index('ix_articles_category_status').using(
      'btree',
      table.categoryId.asc().nullsLast().op('text_ops'),
      table.status.asc().nullsLast().op('text_ops'),
    ),
    // ix_articles_search (GIN on the tsvector column) still exists in Postgres; see the note above.
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [appUsers.id],
      name: 'articles_author_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.categoryId],
      foreignColumns: [educationCategories.id],
      name: 'articles_category_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.reviewerId],
      foreignColumns: [appUsers.id],
      name: 'fk_articles_reviewer',
    }).onDelete('restrict'),
    unique('uq_articles_slug').on(table.slug),
    check(
      'ck_articles_published_at',
      sql`(((status)::text = 'published'::text) = (published_at IS NOT NULL)) OR ((status)::text = 'archived'::text)`,
    ),
    check(
      'ck_articles_published_complete',
      sql`((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM summary)) > 0) AND (length(TRIM(BOTH FROM body)) > 0))`,
    ),
    check(
      'ck_articles_published_reviewed',
      sql`((status)::text <> 'published'::text) OR ((reviewer_id IS NOT NULL) AND (reviewed_on IS NOT NULL) AND (jsonb_array_length(sources) >= 1))`,
    ),
    check(
      'ck_articles_reviewer_differs',
      sql`(reviewer_id IS NULL) OR (reviewer_id <> author_id)`,
    ),
    check(
      'ck_articles_slug',
      sql`(slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text`,
    ),
    check('ck_articles_sources', sql`jsonb_typeof(sources) = 'array'::text`),
    check(
      'ck_articles_status',
      sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[])`,
    ),
    check(
      'ck_articles_time_sensitive',
      sql`(NOT time_sensitive) OR ((valid_as_of IS NOT NULL) AND (review_by IS NOT NULL) AND (review_by > valid_as_of))`,
    ),
    check('ck_articles_title', sql`length(TRIM(BOTH FROM title)) > 0`),
  ],
);

export const quotationExports = pgTable(
  'quotation_exports',
  {
    id: uuid().primaryKey().notNull(),
    revisionId: uuid('revision_id').notNull(),
    requesterId: uuid('requester_id').notNull(),
    status: varchar({ length: 16 }).default('pending').notNull(),
    fileId: varchar('file_id', { length: 32 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    readyAt: timestamp('ready_at', { withTimezone: true, mode: 'string' }),
  },
  (table) => [
    foreignKey({
      columns: [table.requesterId],
      foreignColumns: [appUsers.id],
      name: 'fk_quotation_exports_requester',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.revisionId],
      foreignColumns: [quotationRevisions.id],
      name: 'fk_quotation_exports_revision',
    }).onDelete('restrict'),
    unique('uq_quotation_exports_revision_user').on(
      table.revisionId,
      table.requesterId,
    ),
    check(
      'ck_quotation_exports_file',
      sql`((status)::text = 'ready'::text) = (file_id IS NOT NULL)`,
    ),
    check(
      'ck_quotation_exports_status',
      sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'ready'::character varying])::text[])`,
    ),
  ],
);

export const emailDeliveries = pgTable(
  'email_deliveries',
  {
    id: uuid().primaryKey().notNull(),
    recipientId: uuid('recipient_id').notNull(),
    dedupeKey: varchar('dedupe_key', { length: 255 }).notNull(),
    kind: varchar({ length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.recipientId],
      foreignColumns: [appUsers.id],
      name: 'fk_email_deliveries_recipient',
    }).onDelete('restrict'),
    unique('uq_email_deliveries_dedupe_key').on(table.dedupeKey),
  ],
);

/** Warranty and exclusions every new quotation of a company starts with. */
export const companyQuotationDefaults = pgTable(
  'company_quotation_defaults',
  {
    companyId: uuid('company_id').primaryKey().notNull(),
    warrantyTerms: varchar('warranty_terms', { length: 2000 }),
    exclusions: varchar({ length: 2000 }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'company_quotation_defaults_company_id_fkey',
    }).onDelete('cascade'),
  ],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    userId: uuid('user_id').primaryKey().notNull(),
    remindersEnabled: boolean('reminders_enabled').default(true).notNull(),
    emailEnabled: boolean('email_enabled').default(true).notNull(),
    mutedKinds: text('muted_kinds')
      .array()
      .default(['message.received'])
      .notNull(),
    mutedScreenKinds: text('muted_screen_kinds').array().default([]).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [appUsers.id],
      name: 'fk_notification_preferences_user',
    }).onDelete('cascade'),
  ],
);

export const companyInvites = pgTable(
  'company_invites',
  {
    id: uuid().primaryKey().notNull(),
    companyId: uuid('company_id').notNull(),
    role: varchar({ length: 32 }).default('technician').notNull(),
    name: varchar({ length: 120 }),
    mobile: varchar({ length: 16 }),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    codeHint: varchar('code_hint', { length: 8 }).notNull(),
    createdBy: uuid('created_by').notNull(),
    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'string',
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    usedAt: timestamp('used_at', { withTimezone: true, mode: 'string' }),
    usedBy: uuid('used_by'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_company_invites_company_id').using(
      'btree',
      table.companyId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'fk_company_invites_company',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.createdBy],
      foreignColumns: [appUsers.id],
      name: 'fk_company_invites_creator',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.usedBy],
      foreignColumns: [appUsers.id],
      name: 'fk_company_invites_user',
    }).onDelete('restrict'),
    unique('uq_company_invites_code_hash').on(table.codeHash),
    check('ck_company_invites_role', sql`(role)::text = 'technician'::text`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid().primaryKey().notNull(),
    kind: varchar({ length: 16 }).notNull(),
    brand: varchar({ length: 255 }).notNull(),
    model: varchar({ length: 255 }).notNull(),
    imageUrls: jsonb('image_urls'),
    datasheetUrls: jsonb('datasheet_urls'),
    sourceUrl: text('source_url'),
    verifiedAt: timestamp('verified_at', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    isArchived: boolean('is_archived').default(false).notNull(),
    ownerCompanyId: uuid('owner_company_id').notNull(),
    indicativePrice: numeric('indicative_price', { precision: 18, scale: 2 }),
    currency: varchar({ length: 3 }),
    isDemoPrice: boolean('is_demo_price').default(false).notNull(),
    companyClaim: text('company_claim'),
  },
  (table) => [
    index('ix_products_brand_trgm').using('gin', sql`lower((brand)::text)`),
    index('ix_products_model_trgm').using('gin', sql`lower((model)::text)`),
    index('ix_products_owner_company_id').using(
      'btree',
      table.ownerCompanyId.asc().nullsLast().op('uuid_ops'),
    ),
    index('ix_products_visible_order').using(
      'btree',
      table.kind.asc().nullsLast().op('uuid_ops'),
      table.isArchived.asc().nullsLast().op('uuid_ops'),
      table.brand.asc().nullsLast().op('bool_ops'),
      table.model.asc().nullsLast().op('bool_ops'),
      table.id.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.ownerCompanyId],
      foreignColumns: [companies.id],
      name: 'fk_products_owner_company',
    }).onDelete('restrict'),
    check('ck_products_brand', sql`length(TRIM(BOTH FROM brand)) > 0`),
    check(
      'ck_products_kind',
      sql`(kind)::text = ANY ((ARRAY['panel'::character varying, 'inverter'::character varying])::text[])`,
    ),
    check('ck_products_model', sql`length(TRIM(BOTH FROM model)) > 0`),
    check('ck_products_price', sql`indicative_price >= (0)::numeric`),
    check(
      'ck_products_price_currency',
      sql`((indicative_price IS NULL) AND (currency IS NULL)) OR ((indicative_price IS NOT NULL) AND ((currency)::text ~ '^[A-Z]{3}$'::text))`,
    ),
  ],
);

export const favourites = pgTable(
  'favourites',
  {
    userId: uuid('user_id').notNull(),
    productId: uuid('product_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_favourites_product_id').using(
      'btree',
      table.productId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
      name: 'favourites_product_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [appUsers.id],
      name: 'favourites_user_id_fkey',
    }).onDelete('restrict'),
    primaryKey({
      columns: [table.userId, table.productId],
      name: 'favourites_pkey',
    }),
  ],
);

export const promotions = pgTable(
  'promotions',
  {
    id: uuid().primaryKey().notNull(),
    companyId: uuid('company_id').notNull(),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    imageUrl: text('image_url'),
    startsAt: timestamp('starts_at', { withTimezone: true, mode: 'string' }),
    endsAt: timestamp('ends_at', { withTimezone: true, mode: 'string' }),
    isArchived: boolean('is_archived').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_promotions_company_id').using(
      'btree',
      table.companyId.asc().nullsLast().op('uuid_ops'),
    ),
    foreignKey({
      columns: [table.companyId],
      foreignColumns: [companies.id],
      name: 'fk_promotions_company',
    }).onDelete('restrict'),
    check('ck_promotions_title', sql`length(TRIM(BOTH FROM title)) > 0`),
    check(
      'ck_promotions_window',
      sql`starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at`,
    ),
  ],
);

/** Money a company records as received, for an installation or a repair. */
export const quotationPayments = pgTable(
  'quotation_payments',
  {
    id: uuid().primaryKey().notNull(),
    revisionId: uuid('revision_id'),
    visitId: uuid('visit_id'),
    amount: numeric({ precision: 18, scale: 2 }).notNull(),
    paidOn: date('paid_on', { mode: 'string' }).notNull(),
    method: varchar({ length: 16 }).notNull(),
    reference: varchar({ length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_quotation_payments_revision').on(table.revisionId),
    index('ix_quotation_payments_visit').on(table.visitId),
    foreignKey({
      columns: [table.visitId],
      foreignColumns: [siteVisits.id],
      name: 'fk_quotation_payments_visit',
    }).onDelete('restrict'),
    check(
      'ck_quotation_payments_bill',
      sql`num_nonnulls(revision_id, visit_id) = 1`,
    ),
    foreignKey({
      columns: [table.revisionId],
      foreignColumns: [quotationRevisions.id],
      name: 'fk_quotation_payments_revision',
    }).onDelete('restrict'),
    check('ck_quotation_payments_amount', sql`amount > 0`),
    check(
      'ck_quotation_payments_method',
      sql`method IN ('cash', 'bank_transfer', 'cheque')`,
    ),
  ],
);

export const installationSubmissions = pgTable(
  'installation_submissions',
  {
    id: uuid().primaryKey().notNull(),
    milestoneId: uuid('milestone_id').notNull(),
    submittedBy: uuid('submitted_by').notNull(),
    note: text(),
    assetIds: jsonb('asset_ids').$type<string[]>().notNull(),
    status: varchar({ length: 16 }).default('waiting').notNull(),
    returnReason: text('return_reason'),
    reviewedBy: uuid('reviewed_by'),
    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('ix_installation_submissions_milestone_id').on(table.milestoneId),
    foreignKey({
      columns: [table.milestoneId],
      foreignColumns: [installationMilestones.id],
      name: 'installation_submissions_milestone_id_fkey',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.submittedBy],
      foreignColumns: [appUsers.id],
      name: 'installation_submissions_submitted_by_fkey',
    }).onDelete('restrict'),
  ],
);

export const supportSavedReplies = pgTable('support_saved_replies', {
  id: uuid().primaryKey().notNull(),
  companyId: uuid('company_id').notNull(),
  title: varchar({ length: 80 }).notNull(),
  body: text().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
    .default(sql`clock_timestamp()`)
    .notNull(),
});

export const technicianLeave = pgTable('technician_leave', {
  id: uuid().primaryKey().notNull(),
  companyId: uuid('company_id').notNull(),
  technicianId: uuid('technician_id').notNull(),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  endsOn: date('ends_on', { mode: 'string' }).notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
    .defaultNow()
    .notNull(),
});

export const conversations = pgTable(
  'conversations',
  {
    id: uuid().primaryKey().notNull(),
    companyId: uuid('company_id').notNull(),
    personId: uuid('person_id').notNull(),
    kind: varchar({ length: 16 }).$type<'customer' | 'technician'>().notNull(),
    staffReadAt: timestamp('staff_read_at', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_conversations_person').on(table.companyId, table.personId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().notNull(),
    conversationId: uuid('conversation_id').notNull(),
    sender: varchar({ length: 8 })
      .$type<'staff' | 'person' | 'system'>()
      .notNull(),
    senderId: uuid('sender_id'),
    body: text().default('').notNull(),
    fileId: varchar('file_id', { length: 32 }),
    fileType: varchar('file_type', { length: 64 }),
    fileName: varchar('file_name', { length: 200 }),
    eventKey: varchar('event_key', { length: 200 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    unique('messages_event_key_key').on(table.eventKey),
    index('ix_messages_conversation').on(table.conversationId, table.createdAt),
  ],
);
