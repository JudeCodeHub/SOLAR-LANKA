-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "alembic_version" (
	"version_num" varchar(32) PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clerk_lifecycle_events" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clerk_subject" varchar(255) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"role" varchar(32) DEFAULT 'customer' NOT NULL,
	"is_suspended" boolean DEFAULT false NOT NULL,
	"provider_state" varchar(16) DEFAULT 'active' NOT NULL,
	"provider_event_timestamp" bigint DEFAULT '0' NOT NULL,
	CONSTRAINT "uq_app_users_clerk_subject" UNIQUE("clerk_subject"),
	CONSTRAINT "ck_app_users_role" CHECK ((role)::text = ANY ((ARRAY['customer'::character varying, 'platform_admin'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "company_memberships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"role" varchar(32) NOT NULL,
	"status" varchar(16) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_company_memberships_user_company" UNIQUE("user_id","company_id"),
	CONSTRAINT "ck_company_memberships_role" CHECK ((role)::text = ANY ((ARRAY['company_admin'::character varying, 'sales'::character varying, 'technician'::character varying])::text[])),
	CONSTRAINT "ck_company_memberships_status" CHECK ((status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"publication_status" varchar(16) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"service_districts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"services" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"declared_credentials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "ck_companies_name" CHECK (length(TRIM(BOTH FROM name)) > 0),
	CONSTRAINT "ck_companies_publication_status" CHECK ((publication_status)::text = ANY ((ARRAY['draft'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"company_id" uuid,
	"target_id" uuid NOT NULL,
	"action" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "panels" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"wattage_w" numeric(10, 3),
	"efficiency_percent" numeric(6, 3),
	"cell_type" varchar(100),
	"voltage_at_max_power_v" numeric(10, 3),
	"open_circuit_voltage_v" numeric(10, 3),
	"current_at_max_power_a" numeric(10, 3),
	"short_circuit_current_a" numeric(10, 3),
	"product_warranty_years" numeric(6, 2),
	"performance_warranty_years" numeric(6, 2),
	"warranty_details" text,
	"country_of_manufacture" varchar(100),
	CONSTRAINT "ck_panels_efficiency" CHECK ((efficiency_percent > (0)::numeric) AND (efficiency_percent <= (100)::numeric)),
	CONSTRAINT "ck_panels_imp" CHECK (current_at_max_power_a > (0)::numeric),
	CONSTRAINT "ck_panels_isc" CHECK (short_circuit_current_a > (0)::numeric),
	CONSTRAINT "ck_panels_performance_warranty" CHECK (performance_warranty_years >= (0)::numeric),
	CONSTRAINT "ck_panels_product_warranty" CHECK (product_warranty_years >= (0)::numeric),
	CONSTRAINT "ck_panels_vmp" CHECK (voltage_at_max_power_v > (0)::numeric),
	CONSTRAINT "ck_panels_voc" CHECK (open_circuit_voltage_v > (0)::numeric),
	CONSTRAINT "ck_panels_wattage" CHECK (wattage_w > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "inverters" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"category" varchar(16),
	"capacity_kw" numeric(10, 3),
	"mppt_count" integer,
	"connectivity" jsonb,
	"warranty_years" numeric(6, 2),
	"warranty_details" text,
	"compatibility_notes" text,
	"compatibility_source_url" text,
	"manual_urls" jsonb,
	"manufacturer_document_urls" jsonb,
	"error_code_reference_urls" jsonb,
	CONSTRAINT "ck_inverters_capacity" CHECK (capacity_kw > (0)::numeric),
	CONSTRAINT "ck_inverters_category" CHECK ((category)::text = ANY ((ARRAY['on_grid'::character varying, 'off_grid'::character varying, 'hybrid'::character varying])::text[])),
	CONSTRAINT "ck_inverters_compatibility_source" CHECK ((compatibility_notes IS NULL) OR ((compatibility_source_url IS NOT NULL) AND (length(TRIM(BOTH FROM compatibility_source_url)) > 0))),
	CONSTRAINT "ck_inverters_mppt_count" CHECK (mppt_count >= 0),
	CONSTRAINT "ck_inverters_warranty" CHECK (warranty_years >= (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "product_sources" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"source_title" text,
	"specifications" jsonb NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	CONSTRAINT "ck_product_sources_dates" CHECK (verified_at >= retrieved_at),
	CONSTRAINT "ck_product_sources_specifications" CHECK ((jsonb_typeof(specifications) = 'object'::text) AND (specifications <> '{}'::jsonb)),
	CONSTRAINT "ck_product_sources_url" CHECK (length(TRIM(BOTH FROM source_url)) > 0)
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" varchar(32) NOT NULL,
	"provider_file_id" varchar(255) NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"category" varchar(32) NOT NULL,
	"parent_kind" varchar(32) NOT NULL,
	"parent_id" uuid NOT NULL,
	"visibility" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"public_url" text,
	CONSTRAINT "uq_media_assets_provider_file" UNIQUE("provider","provider_file_id"),
	CONSTRAINT "ck_media_assets_category_parent" CHECK ((((category)::text = ANY ((ARRAY['product_image'::character varying, 'product_datasheet'::character varying])::text[])) AND ((parent_kind)::text = 'product'::text)) OR (((category)::text = ANY ((ARRAY['company_logo'::character varying, 'company_credential_document'::character varying])::text[])) AND ((parent_kind)::text = 'company'::text)) OR (((category)::text = ANY ((ARRAY['installation_gallery'::character varying, 'installation_evidence'::character varying])::text[])) AND ((parent_kind)::text = 'installation'::text)) OR (((category)::text = 'quotation_document'::text) AND ((parent_kind)::text = 'quotation_revision'::text)) OR (((category)::text = 'support_evidence'::text) AND ((parent_kind)::text = 'support_case'::text))),
	CONSTRAINT "ck_media_assets_category_visibility" CHECK ((((category)::text = ANY ((ARRAY['product_image'::character varying, 'company_logo'::character varying, 'installation_gallery'::character varying, 'product_datasheet'::character varying])::text[])) AND ((visibility)::text = 'public'::text)) OR (((category)::text = ANY ((ARRAY['company_credential_document'::character varying, 'quotation_document'::character varying, 'installation_evidence'::character varying, 'support_evidence'::character varying])::text[])) AND ((visibility)::text = 'private'::text))),
	CONSTRAINT "ck_media_assets_provider" CHECK (length(TRIM(BOTH FROM provider)) > 0),
	CONSTRAINT "ck_media_assets_provider_file_id" CHECK (length(TRIM(BOTH FROM provider_file_id)) > 0),
	CONSTRAINT "ck_media_assets_public_url" CHECK (((visibility)::text = 'public'::text) OR (public_url IS NULL))
);
--> statement-breakpoint
CREATE TABLE "saved_estimates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"config_version_id" uuid NOT NULL,
	"input_snapshot" jsonb NOT NULL,
	"configuration_snapshot" jsonb NOT NULL,
	"result_snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_saved_estimates_configuration" CHECK ((jsonb_typeof(configuration_snapshot) = 'object'::text) AND (configuration_snapshot ?& ARRAY['assumptions'::text, 'source_metadata'::text, 'scenario'::text, 'version'::text, 'published_at'::text])),
	CONSTRAINT "ck_saved_estimates_inputs" CHECK ((jsonb_typeof(input_snapshot) = 'object'::text) AND (input_snapshot <> '{}'::jsonb)),
	CONSTRAINT "ck_saved_estimates_result" CHECK ((jsonb_typeof(result_snapshot) = 'object'::text) AND (result_snapshot ?& ARRAY['sizing'::text, 'financial'::text, 'sources'::text]))
);
--> statement-breakpoint
CREATE TABLE "request_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"request_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"status" varchar(16) DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"viewed_at" timestamp with time zone,
	CONSTRAINT "uq_request_delivery_company" UNIQUE("request_id","company_id"),
	CONSTRAINT "ck_request_deliveries_status" CHECK ((status)::text = ANY ((ARRAY['submitted'::character varying, 'viewed'::character varying, 'responding'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "quotation_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"customer_id" uuid NOT NULL,
	"saved_estimate_id" uuid,
	"requirements" jsonb NOT NULL,
	"status" varchar(16) DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"idempotency_key" uuid,
	"submission_fingerprint" varchar(64),
	"submission_response" jsonb,
	CONSTRAINT "uq_quotation_request_customer_key" UNIQUE("customer_id","idempotency_key"),
	CONSTRAINT "ck_quotation_request_idempotency" CHECK (((idempotency_key IS NULL) AND (submission_fingerprint IS NULL) AND (submission_response IS NULL)) OR ((idempotency_key IS NOT NULL) AND ((submission_fingerprint)::text ~ '^[0-9a-f]{64}$'::text) AND (jsonb_typeof(submission_response) = 'object'::text))),
	CONSTRAINT "ck_quotation_requests_requirements" CHECK ((jsonb_typeof(requirements) = 'object'::text) AND (requirements <> '{}'::jsonb)),
	CONSTRAINT "ck_quotation_requests_status" CHECK ((status)::text = ANY ((ARRAY['submitted'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "request_delivery_notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"delivery_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_request_delivery_notes_body" CHECK ((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000))
);
--> statement-breakpoint
CREATE TABLE "quotations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"delivery_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_quotations_delivery" UNIQUE("delivery_id")
);
--> statement-breakpoint
CREATE TABLE "quotation_line_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit_price" numeric(18, 2) NOT NULL,
	"line_total" numeric(18, 2),
	"kind" varchar(16) DEFAULT 'charge' NOT NULL,
	"product_id" uuid,
	"product_snapshot" jsonb,
	CONSTRAINT "uq_quotation_line_position" UNIQUE("revision_id","position"),
	CONSTRAINT "ck_quotation_line_kind_product" CHECK ((((kind)::text = 'equipment'::text) AND (product_id IS NOT NULL)) OR (((kind)::text = 'charge'::text) AND (product_id IS NULL))),
	CONSTRAINT "ck_quotation_line_position" CHECK ("position" > 0),
	CONSTRAINT "ck_quotation_line_quantity" CHECK (quantity > (0)::numeric),
	CONSTRAINT "ck_quotation_line_total" CHECK (line_total >= (0)::numeric),
	CONSTRAINT "ck_quotation_line_unit_price" CHECK (unit_price >= (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "installations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"accepted_revision_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_installations_accepted_revision" UNIQUE("accepted_revision_id")
);
--> statement-breakpoint
CREATE TABLE "quotation_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"quotation_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"status" varchar(16) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"subtotal" numeric(18, 2),
	"discount" numeric(18, 2),
	"tax" numeric(18, 2),
	"total" numeric(18, 2),
	"sent_at" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"discount_kind" varchar(8) DEFAULT 'none' NOT NULL,
	"discount_value" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"tax_rate_percent" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"capacity_kwp" numeric(10, 3),
	"warranty_terms" text,
	"exclusions" text,
	"validity_days" integer,
	"notes" text,
	"request_id" uuid NOT NULL,
	CONSTRAINT "uq_quotation_revision_number" UNIQUE("quotation_id","revision_number"),
	CONSTRAINT "ck_quotation_capacity_kwp" CHECK (capacity_kwp > (0)::numeric),
	CONSTRAINT "ck_quotation_discount_kind" CHECK ((discount_kind)::text = ANY ((ARRAY['none'::character varying, 'fixed'::character varying, 'percent'::character varying])::text[])),
	CONSTRAINT "ck_quotation_discount_value" CHECK (discount_value >= (0)::numeric),
	CONSTRAINT "ck_quotation_exclusions" CHECK ((length(TRIM(BOTH FROM exclusions)) >= 1) AND (length(TRIM(BOTH FROM exclusions)) <= 2000)),
	CONSTRAINT "ck_quotation_notes" CHECK (length(notes) <= 4000),
	CONSTRAINT "ck_quotation_revision_number" CHECK (revision_number > 0),
	CONSTRAINT "ck_quotation_revision_status" CHECK ((status)::text = ANY ((ARRAY['draft'::character varying, 'sent'::character varying, 'revised'::character varying, 'accepted'::character varying, 'declined'::character varying, 'expired'::character varying, 'withdrawn'::character varying])::text[])),
	CONSTRAINT "ck_quotation_revision_validity" CHECK (((sent_at IS NULL) AND (valid_until IS NULL)) OR ((sent_at IS NOT NULL) AND (valid_until > sent_at) AND (valid_until <= (sent_at + '90 days'::interval)))),
	CONSTRAINT "ck_quotation_tax_rate" CHECK ((tax_rate_percent >= (0)::numeric) AND (tax_rate_percent <= (100)::numeric)),
	CONSTRAINT "ck_quotation_validity_days" CHECK ((validity_days >= 1) AND (validity_days <= 90)),
	CONSTRAINT "ck_quotation_warranty_terms" CHECK ((length(TRIM(BOTH FROM warranty_terms)) >= 1) AND (length(TRIM(BOTH FROM warranty_terms)) <= 2000))
);
--> statement-breakpoint
CREATE TABLE "installation_milestones" (
	"id" uuid PRIMARY KEY NOT NULL,
	"installation_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" varchar(32) NOT NULL,
	"status" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"evidence_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "uq_installation_milestone_position" UNIQUE("installation_id","position"),
	CONSTRAINT "uq_installation_milestone_kind" UNIQUE("installation_id","kind"),
	CONSTRAINT "ck_installation_milestones_position" CHECK (("position" >= 1) AND ("position" <= 8)),
	CONSTRAINT "ck_installation_milestones_status" CHECK ((status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "installation_milestone_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"milestone_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"from_status" varchar(16) NOT NULL,
	"to_status" varchar(16) NOT NULL,
	"reason" text,
	"delay_until" timestamp with time zone,
	"next_action" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "installation_internal_notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"installation_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_key" varchar(200) NOT NULL,
	"event_type" varchar(64) NOT NULL,
	"aggregate_kind" varchar(64) NOT NULL,
	"aggregate_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"dispatched_at" timestamp with time zone,
	CONSTRAINT "uq_outbox_events_event_key" UNIQUE("event_key"),
	CONSTRAINT "ck_outbox_events_attempts" CHECK (attempts >= 0),
	CONSTRAINT "ck_outbox_events_status" CHECK ((status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'delivered'::character varying, 'failed'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipient_id" uuid NOT NULL,
	"kind" varchar(64) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"target_kind" varchar(64),
	"target_id" uuid,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dedupe_key" varchar(255),
	CONSTRAINT "uq_notifications_dedupe_key" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "company_reviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"outcome" varchar(24) NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "ck_company_reviews_outcome" CHECK ((outcome)::text = ANY ((ARRAY['submitted'::character varying, 'approved'::character varying, 'rejected'::character varying, 'returned_to_draft'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "estimator_config_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"scenario" varchar(64) NOT NULL,
	"version" integer NOT NULL,
	"status" varchar(16) NOT NULL,
	"assumptions" jsonb NOT NULL,
	"source_metadata" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"is_archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "uq_estimator_config_scenario_version" UNIQUE("scenario","version"),
	CONSTRAINT "ck_estimator_config_assumptions" CHECK ((jsonb_typeof(assumptions) = 'object'::text) AND (assumptions <> '{}'::jsonb)),
	CONSTRAINT "ck_estimator_config_publication" CHECK ((((status)::text = 'draft'::text) AND (published_at IS NULL)) OR (((status)::text = 'published'::text) AND (published_at IS NOT NULL))),
	CONSTRAINT "ck_estimator_config_sources" CHECK ((jsonb_typeof(source_metadata) = 'object'::text) AND (source_metadata ?& ARRAY['yield'::text, 'tariff'::text, 'cost'::text]) AND (jsonb_typeof((source_metadata -> 'yield'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'tariff'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'cost'::text)) = 'object'::text)),
	CONSTRAINT "ck_estimator_config_status" CHECK ((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying])::text[])),
	CONSTRAINT "ck_estimator_config_version_positive" CHECK (version > 0)
);
--> statement-breakpoint
CREATE TABLE "installation_assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"installation_id" uuid NOT NULL,
	"technician_id" uuid NOT NULL,
	"assigned_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_installation_assignments_pair" UNIQUE("installation_id","technician_id")
);
--> statement-breakpoint
CREATE TABLE "site_visit_slots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visit_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"kind" varchar(16) NOT NULL,
	CONSTRAINT "uq_site_visit_slots_position" UNIQUE("visit_id","position","kind"),
	CONSTRAINT "ck_site_visit_slots_kind" CHECK ((kind)::text = ANY ((ARRAY['preferred'::character varying, 'proposed'::character varying])::text[])),
	CONSTRAINT "ck_site_visit_slots_order" CHECK (ends_at > starts_at),
	CONSTRAINT "ck_site_visit_slots_position" CHECK (("position" >= 1) AND ("position" <= 3))
);
--> statement-breakpoint
CREATE TABLE "site_visit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visit_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" varchar(32) NOT NULL,
	"from_status" varchar(24),
	"to_status" varchar(24) NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_visits" (
	"id" uuid PRIMARY KEY NOT NULL,
	"installation_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"status" varchar(24) NOT NULL,
	"timezone" varchar(64) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"technician_id" uuid,
	"confirmed_starts_at" timestamp with time zone,
	"confirmed_ends_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"completed_by" uuid,
	"completion_summary" text,
	CONSTRAINT "ck_site_visits_completion" CHECK (((status)::text = 'completed'::text) = ((completed_at IS NOT NULL) AND (completed_by IS NOT NULL))),
	CONSTRAINT "ck_site_visits_status" CHECK ((status)::text = ANY ((ARRAY['requested'::character varying, 'alternatives_offered'::character varying, 'confirmed'::character varying, 'cancelled'::character varying, 'completed'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "site_visit_notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visit_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_visit_evidence" (
	"id" uuid PRIMARY KEY NOT NULL,
	"visit_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "uq_site_visit_evidence_asset" UNIQUE("asset_id")
);
--> statement-breakpoint
CREATE TABLE "troubleshooting_references" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"code" varchar(64),
	"title" varchar(200) NOT NULL,
	"steps" jsonb NOT NULL,
	"safety_level" varchar(24) NOT NULL,
	"hazard_warning" text,
	"source_title" varchar(300) NOT NULL,
	"source_url" text NOT NULL,
	"source_page" varchar(64),
	"verified_on" timestamp with time zone,
	"is_sample" boolean NOT NULL,
	"status" varchar(16) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_troubleshooting_hazard_warning" CHECK (((safety_level)::text <> 'hazard'::text) OR (length(TRIM(BOTH FROM COALESCE(hazard_warning, ''::text))) > 0)),
	CONSTRAINT "ck_troubleshooting_published_sourced" CHECK (((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM source_url)) > 0) AND (verified_on IS NOT NULL) AND (length(TRIM(BOTH FROM source_title)) > 0))),
	CONSTRAINT "ck_troubleshooting_safety" CHECK ((safety_level)::text = ANY ((ARRAY['safe_observation'::character varying, 'hazard'::character varying])::text[])),
	CONSTRAINT "ck_troubleshooting_status" CHECK ((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[])),
	CONSTRAINT "ck_troubleshooting_steps" CHECK ((jsonb_typeof(steps) = 'array'::text) AND ((jsonb_array_length(steps) >= 1) AND (jsonb_array_length(steps) <= 10)))
);
--> statement-breakpoint
CREATE TABLE "support_cases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"customer_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"installation_id" uuid NOT NULL,
	"product_id" uuid,
	"symptom" text NOT NULL,
	"observed_code" varchar(64),
	"unsafe_now" boolean NOT NULL,
	"status" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_support_status" CHECK ((status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'resolved'::character varying, 'closed'::character varying])::text[])),
	CONSTRAINT "ck_support_symptom" CHECK (length(TRIM(BOTH FROM symptom)) > 0)
);
--> statement-breakpoint
CREATE TABLE "support_case_attachments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"case_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "uq_support_attachment_asset" UNIQUE("asset_id")
);
--> statement-breakpoint
CREATE TABLE "support_case_assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"case_id" uuid NOT NULL,
	"technician_id" uuid NOT NULL,
	"assigned_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_support_assignment_pair" UNIQUE("case_id","technician_id")
);
--> statement-breakpoint
CREATE TABLE "support_case_updates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"case_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"actor_role" varchar(16) NOT NULL,
	"kind" varchar(16) NOT NULL,
	"from_status" varchar(16),
	"to_status" varchar(16),
	"body" text,
	"shared" boolean NOT NULL,
	"subject_id" uuid,
	"idempotency_key" uuid,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "ck_support_update_kind" CHECK ((kind)::text = ANY ((ARRAY['message'::character varying, 'status'::character varying, 'assigned'::character varying, 'unassigned'::character varying])::text[])),
	CONSTRAINT "ck_support_update_role" CHECK ((actor_role)::text = ANY ((ARRAY['customer'::character varying, 'staff'::character varying, 'technician'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "education_categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" varchar(500),
	"position" integer NOT NULL,
	CONSTRAINT "uq_education_categories_slug" UNIQUE("slug"),
	CONSTRAINT "ck_education_categories_name" CHECK (length(TRIM(BOTH FROM name)) > 0),
	CONSTRAINT "ck_education_categories_slug" CHECK ((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)
);
--> statement-breakpoint
CREATE TABLE "articles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"slug" varchar(80) NOT NULL,
	"title" varchar(200) NOT NULL,
	"summary" varchar(500) NOT NULL,
	"body" text NOT NULL,
	"language" varchar(8) NOT NULL,
	"status" varchar(16) NOT NULL,
	"author_id" uuid NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (((setweight(to_tsvector('english'::regconfig, (COALESCE(title, ''::character varying))::text), 'A'::"char") || setweight(to_tsvector('english'::regconfig, (COALESCE(summary, ''::character varying))::text), 'B'::"char")) || setweight(to_tsvector('english'::regconfig, COALESCE(body, ''::text)), 'C'::"char"))) STORED,
	"reviewer_id" uuid,
	"reviewed_on" date,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"time_sensitive" boolean DEFAULT false NOT NULL,
	"valid_as_of" date,
	"review_by" date,
	"is_sample" boolean DEFAULT true NOT NULL,
	CONSTRAINT "uq_articles_slug" UNIQUE("slug"),
	CONSTRAINT "ck_articles_published_at" CHECK ((((status)::text = 'published'::text) = (published_at IS NOT NULL)) OR ((status)::text = 'archived'::text)),
	CONSTRAINT "ck_articles_published_complete" CHECK (((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM summary)) > 0) AND (length(TRIM(BOTH FROM body)) > 0))),
	CONSTRAINT "ck_articles_published_reviewed" CHECK (((status)::text <> 'published'::text) OR ((reviewer_id IS NOT NULL) AND (reviewed_on IS NOT NULL) AND (jsonb_array_length(sources) >= 1))),
	CONSTRAINT "ck_articles_reviewer_differs" CHECK ((reviewer_id IS NULL) OR (reviewer_id <> author_id)),
	CONSTRAINT "ck_articles_slug" CHECK ((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text),
	CONSTRAINT "ck_articles_sources" CHECK (jsonb_typeof(sources) = 'array'::text),
	CONSTRAINT "ck_articles_status" CHECK ((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[])),
	CONSTRAINT "ck_articles_time_sensitive" CHECK ((NOT time_sensitive) OR ((valid_as_of IS NOT NULL) AND (review_by IS NOT NULL) AND (review_by > valid_as_of))),
	CONSTRAINT "ck_articles_title" CHECK (length(TRIM(BOTH FROM title)) > 0)
);
--> statement-breakpoint
CREATE TABLE "quotation_exports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"file_id" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "uq_quotation_exports_revision_user" UNIQUE("revision_id","requester_id"),
	CONSTRAINT "ck_quotation_exports_file" CHECK (((status)::text = 'ready'::text) = (file_id IS NOT NULL)),
	CONSTRAINT "ck_quotation_exports_status" CHECK ((status)::text = ANY ((ARRAY['pending'::character varying, 'ready'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "email_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipient_id" uuid NOT NULL,
	"dedupe_key" varchar(255) NOT NULL,
	"kind" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_email_deliveries_dedupe_key" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"reminders_enabled" boolean DEFAULT true NOT NULL,
	"email_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"role" varchar(32) DEFAULT 'technician' NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"code_hint" varchar(8) NOT NULL,
	"created_by" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"used_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_company_invites_code_hash" UNIQUE("code_hash"),
	CONSTRAINT "ck_company_invites_role" CHECK ((role)::text = 'technician'::text)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" varchar(16) NOT NULL,
	"brand" varchar(255) NOT NULL,
	"model" varchar(255) NOT NULL,
	"image_urls" jsonb,
	"datasheet_urls" jsonb,
	"source_url" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"owner_company_id" uuid NOT NULL,
	"indicative_price" numeric(18, 2),
	"currency" varchar(3),
	"is_demo_price" boolean DEFAULT false NOT NULL,
	"company_claim" text,
	CONSTRAINT "ck_products_brand" CHECK (length(TRIM(BOTH FROM brand)) > 0),
	CONSTRAINT "ck_products_kind" CHECK ((kind)::text = ANY ((ARRAY['panel'::character varying, 'inverter'::character varying])::text[])),
	CONSTRAINT "ck_products_model" CHECK (length(TRIM(BOTH FROM model)) > 0),
	CONSTRAINT "ck_products_price" CHECK (indicative_price >= (0)::numeric),
	CONSTRAINT "ck_products_price_currency" CHECK (((indicative_price IS NULL) AND (currency IS NULL)) OR ((indicative_price IS NOT NULL) AND ((currency)::text ~ '^[A-Z]{3}$'::text)))
);
--> statement-breakpoint
CREATE TABLE "favourites" (
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favourites_pkey" PRIMARY KEY("user_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "company_memberships" ADD CONSTRAINT "company_memberships_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_memberships" ADD CONSTRAINT "company_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "panels" ADD CONSTRAINT "panels_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inverters" ADD CONSTRAINT "inverters_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_sources" ADD CONSTRAINT "product_sources_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_estimates" ADD CONSTRAINT "saved_estimates_config_version_id_fkey" FOREIGN KEY ("config_version_id") REFERENCES "public"."estimator_config_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_estimates" ADD CONSTRAINT "saved_estimates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_deliveries" ADD CONSTRAINT "request_deliveries_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_deliveries" ADD CONSTRAINT "request_deliveries_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "public"."quotation_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_requests" ADD CONSTRAINT "quotation_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_requests" ADD CONSTRAINT "quotation_requests_saved_estimate_id_fkey" FOREIGN KEY ("saved_estimate_id") REFERENCES "public"."saved_estimates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_delivery_notes" ADD CONSTRAINT "request_delivery_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_delivery_notes" ADD CONSTRAINT "request_delivery_notes_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "public"."request_deliveries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "public"."request_deliveries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_line_items" ADD CONSTRAINT "fk_quotation_line_items_product" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_line_items" ADD CONSTRAINT "quotation_line_items_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "public"."quotation_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installations" ADD CONSTRAINT "installations_accepted_revision_id_fkey" FOREIGN KEY ("accepted_revision_id") REFERENCES "public"."quotation_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_revisions" ADD CONSTRAINT "fk_quotation_revisions_request" FOREIGN KEY ("request_id") REFERENCES "public"."quotation_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_revisions" ADD CONSTRAINT "quotation_revisions_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "public"."quotations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_milestones" ADD CONSTRAINT "installation_milestones_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."installations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_milestone_events" ADD CONSTRAINT "installation_milestone_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_milestone_events" ADD CONSTRAINT "installation_milestone_events_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "public"."installation_milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_internal_notes" ADD CONSTRAINT "installation_internal_notes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_internal_notes" ADD CONSTRAINT "installation_internal_notes_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."installations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_reviews" ADD CONSTRAINT "company_reviews_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_reviews" ADD CONSTRAINT "company_reviews_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_assignments" ADD CONSTRAINT "installation_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_assignments" ADD CONSTRAINT "installation_assignments_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."installations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installation_assignments" ADD CONSTRAINT "installation_assignments_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_slots" ADD CONSTRAINT "site_visit_slots_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "public"."site_visits"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_events" ADD CONSTRAINT "site_visit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_events" ADD CONSTRAINT "site_visit_events_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "public"."site_visits"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "fk_site_visits_completed_by" FOREIGN KEY ("completed_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "fk_site_visits_technician" FOREIGN KEY ("technician_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."installations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_notes" ADD CONSTRAINT "site_visit_notes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_notes" ADD CONSTRAINT "site_visit_notes_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "public"."site_visits"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_evidence" ADD CONSTRAINT "site_visit_evidence_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_evidence" ADD CONSTRAINT "site_visit_evidence_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visit_evidence" ADD CONSTRAINT "site_visit_evidence_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "public"."site_visits"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "troubleshooting_references" ADD CONSTRAINT "troubleshooting_references_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "troubleshooting_references" ADD CONSTRAINT "troubleshooting_references_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."installations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_attachments" ADD CONSTRAINT "support_case_attachments_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_attachments" ADD CONSTRAINT "support_case_attachments_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "public"."support_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_assignments" ADD CONSTRAINT "support_case_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_assignments" ADD CONSTRAINT "support_case_assignments_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "public"."support_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_assignments" ADD CONSTRAINT "support_case_assignments_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_updates" ADD CONSTRAINT "support_case_updates_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_updates" ADD CONSTRAINT "support_case_updates_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "public"."support_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_case_updates" ADD CONSTRAINT "support_case_updates_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."education_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "fk_articles_reviewer" FOREIGN KEY ("reviewer_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_exports" ADD CONSTRAINT "fk_quotation_exports_requester" FOREIGN KEY ("requester_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_exports" ADD CONSTRAINT "fk_quotation_exports_revision" FOREIGN KEY ("revision_id") REFERENCES "public"."quotation_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "fk_email_deliveries_recipient" FOREIGN KEY ("recipient_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "fk_notification_preferences_user" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invites" ADD CONSTRAINT "fk_company_invites_company" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invites" ADD CONSTRAINT "fk_company_invites_creator" FOREIGN KEY ("created_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invites" ADD CONSTRAINT "fk_company_invites_user" FOREIGN KEY ("used_by") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "fk_products_owner_company" FOREIGN KEY ("owner_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favourites" ADD CONSTRAINT "favourites_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favourites" ADD CONSTRAINT "favourites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_company_memberships_company_id" ON "company_memberships" USING btree ("company_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_companies_status_created" ON "companies" USING btree ("publication_status" text_ops,"created_at" text_ops,"id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_companies_status_name" ON "companies" USING btree ("publication_status" uuid_ops,"name" uuid_ops,"id" text_ops);--> statement-breakpoint
CREATE INDEX "ix_audit_events_company_id" ON "audit_events" USING btree ("company_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_panels_efficiency_percent" ON "panels" USING btree ("efficiency_percent" numeric_ops);--> statement-breakpoint
CREATE INDEX "ix_panels_wattage_w" ON "panels" USING btree ("wattage_w" numeric_ops);--> statement-breakpoint
CREATE INDEX "ix_inverters_category_capacity" ON "inverters" USING btree ("category" numeric_ops,"capacity_kw" numeric_ops);--> statement-breakpoint
CREATE INDEX "ix_product_sources_product_id" ON "product_sources" USING btree ("product_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_media_assets_owner_user_id" ON "media_assets" USING btree ("owner_user_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_media_assets_parent" ON "media_assets" USING btree ("parent_kind" uuid_ops,"parent_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_saved_estimates_user_id" ON "saved_estimates" USING btree ("user_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_request_deliveries_company_status" ON "request_deliveries" USING btree ("company_id" text_ops,"status" text_ops);--> statement-breakpoint
CREATE INDEX "ix_quotation_requests_customer_id" ON "quotation_requests" USING btree ("customer_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_request_delivery_notes_order" ON "request_delivery_notes" USING btree ("delivery_id" uuid_ops,"created_at" timestamptz_ops,"id" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "ix_quotation_line_items_revision" ON "quotation_line_items" USING btree ("revision_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_quotation_revisions_quotation_created" ON "quotation_revisions" USING btree ("quotation_id" timestamptz_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_quotation_revisions_one_accepted_request" ON "quotation_revisions" USING btree ("request_id" uuid_ops) WHERE ((status)::text = 'accepted'::text);--> statement-breakpoint
CREATE INDEX "ix_installation_milestone_events_milestone_id" ON "installation_milestone_events" USING btree ("milestone_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_installation_internal_notes_installation" ON "installation_internal_notes" USING btree ("installation_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_outbox_events_status_created" ON "outbox_events" USING btree ("status" text_ops,"created_at" text_ops);--> statement-breakpoint
CREATE INDEX "ix_notifications_recipient_created" ON "notifications" USING btree ("recipient_id" timestamptz_ops,"created_at" timestamptz_ops,"id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_company_reviews_company_id" ON "company_reviews" USING btree ("company_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_installation_assignments_installation_id" ON "installation_assignments" USING btree ("installation_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_installation_assignments_technician_id" ON "installation_assignments" USING btree ("technician_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_site_visit_slots_visit_id" ON "site_visit_slots" USING btree ("visit_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_site_visit_events_visit_id" ON "site_visit_events" USING btree ("visit_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_site_visits_installation_id" ON "site_visits" USING btree ("installation_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_site_visits_one_open" ON "site_visits" USING btree ("installation_id" uuid_ops) WHERE ((status)::text = ANY ((ARRAY['requested'::character varying, 'alternatives_offered'::character varying])::text[]));--> statement-breakpoint
CREATE INDEX "ix_site_visit_notes_visit_id" ON "site_visit_notes" USING btree ("visit_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_site_visit_evidence_visit_id" ON "site_visit_evidence" USING btree ("visit_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_troubleshooting_product_status" ON "troubleshooting_references" USING btree ("product_id" text_ops,"status" text_ops);--> statement-breakpoint
CREATE INDEX "ix_support_cases_company_status" ON "support_cases" USING btree ("company_id" text_ops,"status" text_ops);--> statement-breakpoint
CREATE INDEX "ix_support_cases_customer_id" ON "support_cases" USING btree ("customer_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_support_case_attachments_case_id" ON "support_case_attachments" USING btree ("case_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_support_case_assignments_case_id" ON "support_case_assignments" USING btree ("case_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_support_case_assignments_technician_id" ON "support_case_assignments" USING btree ("technician_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_support_case_updates_case_id" ON "support_case_updates" USING btree ("case_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_support_update_idempotency" ON "support_case_updates" USING btree ("case_id" uuid_ops,"actor_id" uuid_ops,"idempotency_key" uuid_ops) WHERE (idempotency_key IS NOT NULL);--> statement-breakpoint
CREATE INDEX "ix_articles_category_status" ON "articles" USING btree ("category_id" text_ops,"status" text_ops);--> statement-breakpoint
CREATE INDEX "ix_articles_search" ON "articles" USING gin ("search" tsvector_ops);--> statement-breakpoint
CREATE INDEX "ix_company_invites_company_id" ON "company_invites" USING btree ("company_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_products_brand_trgm" ON "products" USING gin (lower((brand)::text) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "ix_products_model_trgm" ON "products" USING gin (lower((model)::text) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "ix_products_owner_company_id" ON "products" USING btree ("owner_company_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_products_visible_order" ON "products" USING btree ("kind" uuid_ops,"is_archived" uuid_ops,"brand" bool_ops,"model" bool_ops,"id" uuid_ops);--> statement-breakpoint
CREATE INDEX "ix_favourites_product_id" ON "favourites" USING btree ("product_id" uuid_ops);
*/