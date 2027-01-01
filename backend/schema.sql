
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';

CREATE FUNCTION public.enforce_revision_request() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        DECLARE actual_request_id uuid;
        BEGIN
            SELECT delivery.request_id INTO actual_request_id
            FROM quotations AS quotation
            JOIN request_deliveries AS delivery ON delivery.id = quotation.delivery_id
            WHERE quotation.id = NEW.quotation_id;
            IF actual_request_id IS NULL OR NEW.request_id IS DISTINCT FROM actual_request_id THEN
                RAISE EXCEPTION 'Quotation revision request does not match its delivery'
                    USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;

CREATE FUNCTION public.prevent_delivery_reparent() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN
            IF NEW.request_id IS DISTINCT FROM OLD.request_id THEN
                RAISE EXCEPTION 'Recipient delivery request cannot change'
                    USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;

CREATE FUNCTION public.prevent_published_estimator_config_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.status = 'published' THEN
        RAISE EXCEPTION 'Published estimator configurations are immutable';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.prevent_quotation_reparent() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN
            IF NEW.delivery_id IS DISTINCT FROM OLD.delivery_id THEN
                RAISE EXCEPTION 'Quotation delivery cannot change'
                    USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;

CREATE FUNCTION public.prevent_sent_line_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        DECLARE parent_status text;
        BEGIN
            IF TG_OP <> 'INSERT' THEN
                SELECT status INTO parent_status FROM quotation_revisions
                    WHERE id = OLD.revision_id FOR SHARE;
                IF parent_status <> 'draft' THEN
                    RAISE EXCEPTION 'Sent quotation lines are immutable'
                        USING ERRCODE = '23514';
                END IF;
            END IF;
            IF TG_OP <> 'DELETE' THEN
                SELECT status INTO parent_status FROM quotation_revisions
                    WHERE id = NEW.revision_id FOR SHARE;
                IF parent_status <> 'draft' THEN
                    RAISE EXCEPTION 'Sent quotation lines are immutable'
                        USING ERRCODE = '23514';
                END IF;
            END IF;
            IF TG_OP = 'DELETE' THEN
                RETURN OLD;
            END IF;
            RETURN NEW;
        END;
        $$;

CREATE FUNCTION public.prevent_sent_revision_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN
            IF TG_OP = 'DELETE' THEN
                IF OLD.status <> 'draft' THEN
                    RAISE EXCEPTION 'Sent quotation revisions are immutable'
                        USING ERRCODE = '23514';
                END IF;
                RETURN OLD;
            END IF;
            IF OLD.status <> 'draft'
               AND (to_jsonb(OLD) - 'status') IS DISTINCT FROM
                   (to_jsonb(NEW) - 'status') THEN
                RAISE EXCEPTION 'Sent quotation terms are immutable'
                    USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;

CREATE TABLE public.account (
    id text NOT NULL,
    account_id text NOT NULL,
    provider_id text NOT NULL,
    user_id text NOT NULL,
    access_token text,
    refresh_token text,
    id_token text,
    access_token_expires_at timestamp without time zone,
    refresh_token_expires_at timestamp without time zone,
    scope text,
    password text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone NOT NULL
);

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);

CREATE TABLE public.app_users (
    id uuid NOT NULL,
    clerk_subject character varying(255) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    role character varying(32) DEFAULT 'customer'::character varying NOT NULL,
    is_suspended boolean DEFAULT false NOT NULL,
    provider_state character varying(16) DEFAULT 'active'::character varying NOT NULL,
    provider_event_timestamp bigint DEFAULT '0'::bigint NOT NULL,
    CONSTRAINT ck_app_users_role CHECK (((role)::text = ANY ((ARRAY['customer'::character varying, 'platform_admin'::character varying])::text[])))
);

CREATE TABLE public.articles (
    id uuid NOT NULL,
    category_id uuid NOT NULL,
    slug character varying(80) NOT NULL,
    title character varying(200) NOT NULL,
    summary character varying(500) NOT NULL,
    body text NOT NULL,
    language character varying(8) NOT NULL,
    status character varying(16) NOT NULL,
    author_id uuid NOT NULL,
    published_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    search tsvector GENERATED ALWAYS AS (((setweight(to_tsvector('english'::regconfig, (COALESCE(title, ''::character varying))::text), 'A'::"char") || setweight(to_tsvector('english'::regconfig, (COALESCE(summary, ''::character varying))::text), 'B'::"char")) || setweight(to_tsvector('english'::regconfig, COALESCE(body, ''::text)), 'C'::"char"))) STORED,
    reviewer_id uuid,
    reviewed_on date,
    sources jsonb DEFAULT '[]'::jsonb NOT NULL,
    time_sensitive boolean DEFAULT false NOT NULL,
    valid_as_of date,
    review_by date,
    is_sample boolean DEFAULT true NOT NULL,
    CONSTRAINT ck_articles_published_at CHECK (((((status)::text = 'published'::text) = (published_at IS NOT NULL)) OR ((status)::text = 'archived'::text))),
    CONSTRAINT ck_articles_published_complete CHECK ((((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM summary)) > 0) AND (length(TRIM(BOTH FROM body)) > 0)))),
    CONSTRAINT ck_articles_published_reviewed CHECK ((((status)::text <> 'published'::text) OR ((reviewer_id IS NOT NULL) AND (reviewed_on IS NOT NULL) AND (jsonb_array_length(sources) >= 1)))),
    CONSTRAINT ck_articles_reviewer_differs CHECK (((reviewer_id IS NULL) OR (reviewer_id <> author_id))),
    CONSTRAINT ck_articles_slug CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_articles_sources CHECK ((jsonb_typeof(sources) = 'array'::text)),
    CONSTRAINT ck_articles_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[]))),
    CONSTRAINT ck_articles_time_sensitive CHECK (((NOT time_sensitive) OR ((valid_as_of IS NOT NULL) AND (review_by IS NOT NULL) AND (review_by > valid_as_of)))),
    CONSTRAINT ck_articles_title CHECK ((length(TRIM(BOTH FROM title)) > 0))
);

CREATE TABLE public.audit_events (
    id uuid NOT NULL,
    actor_id uuid NOT NULL,
    company_id uuid,
    target_id uuid NOT NULL,
    action character varying(64) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.clerk_lifecycle_events (
    id character varying(255) NOT NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.companies (
    id uuid NOT NULL,
    name character varying(255) NOT NULL,
    publication_status character varying(16) DEFAULT 'draft'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    service_districts jsonb DEFAULT '[]'::jsonb NOT NULL,
    services jsonb DEFAULT '[]'::jsonb NOT NULL,
    declared_credentials jsonb DEFAULT '[]'::jsonb NOT NULL,
    description text,
    contact_email character varying(255),
    contact_phone character varying(32),
    website character varying(255),
    office_address text,
    support_replies_added boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_companies_name CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT ck_companies_publication_status CHECK (((publication_status)::text = ANY ((ARRAY['draft'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);

CREATE TABLE public.company_invites (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    role character varying(32) DEFAULT 'technician'::character varying NOT NULL,
    code_hash character varying(64) NOT NULL,
    code_hint character varying(8) NOT NULL,
    created_by uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    used_at timestamp with time zone,
    used_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(120),
    mobile character varying(16),
    CONSTRAINT ck_company_invites_role CHECK (((role)::text = 'technician'::text))
);

CREATE TABLE public.company_memberships (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    company_id uuid NOT NULL,
    role character varying(32) NOT NULL,
    status character varying(16) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    mobile character varying(16),
    CONSTRAINT ck_company_memberships_role CHECK (((role)::text = ANY ((ARRAY['company_admin'::character varying, 'sales'::character varying, 'technician'::character varying])::text[]))),
    CONSTRAINT ck_company_memberships_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying])::text[])))
);

CREATE TABLE public.company_quotation_defaults (
    company_id uuid NOT NULL,
    warranty_terms character varying(2000),
    exclusions character varying(2000),
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.company_reviews (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    outcome character varying(24) NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT ck_company_reviews_outcome CHECK (((outcome)::text = ANY ((ARRAY['submitted'::character varying, 'approved'::character varying, 'rejected'::character varying, 'returned_to_draft'::character varying])::text[])))
);

CREATE TABLE public.conversations (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    person_id uuid NOT NULL,
    kind character varying(16) NOT NULL,
    staff_read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT conversations_kind_check CHECK (((kind)::text = ANY ((ARRAY['customer'::character varying, 'technician'::character varying])::text[])))
);

CREATE TABLE public.education_categories (
    id uuid NOT NULL,
    slug character varying(80) NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(500),
    "position" integer NOT NULL,
    CONSTRAINT ck_education_categories_name CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT ck_education_categories_slug CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))
);

CREATE TABLE public.email_deliveries (
    id uuid NOT NULL,
    recipient_id uuid NOT NULL,
    dedupe_key character varying(255) NOT NULL,
    kind character varying(64) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.estimator_config_versions (
    id uuid NOT NULL,
    scenario character varying(64) NOT NULL,
    version integer NOT NULL,
    status character varying(16) NOT NULL,
    assumptions jsonb NOT NULL,
    source_metadata jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    published_at timestamp with time zone,
    is_archived boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_estimator_config_assumptions CHECK (((jsonb_typeof(assumptions) = 'object'::text) AND (assumptions <> '{}'::jsonb))),
    CONSTRAINT ck_estimator_config_publication CHECK (((((status)::text = 'draft'::text) AND (published_at IS NULL)) OR (((status)::text = 'published'::text) AND (published_at IS NOT NULL)))),
    CONSTRAINT ck_estimator_config_sources CHECK (((jsonb_typeof(source_metadata) = 'object'::text) AND (source_metadata ?& ARRAY['yield'::text, 'tariff'::text, 'cost'::text]) AND (jsonb_typeof((source_metadata -> 'yield'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'tariff'::text)) = 'object'::text) AND (jsonb_typeof((source_metadata -> 'cost'::text)) = 'object'::text))),
    CONSTRAINT ck_estimator_config_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying])::text[]))),
    CONSTRAINT ck_estimator_config_version_positive CHECK ((version > 0))
);

CREATE TABLE public.favourites (
    user_id uuid NOT NULL,
    product_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.installation_assignments (
    id uuid NOT NULL,
    installation_id uuid NOT NULL,
    technician_id uuid NOT NULL,
    assigned_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.installation_internal_notes (
    id uuid NOT NULL,
    installation_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.installation_milestone_events (
    id uuid NOT NULL,
    milestone_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    from_status character varying(16) NOT NULL,
    to_status character varying(16) NOT NULL,
    reason text,
    delay_until timestamp with time zone,
    next_action text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.installation_milestones (
    id uuid NOT NULL,
    installation_id uuid NOT NULL,
    "position" integer NOT NULL,
    kind character varying(32) NOT NULL,
    status character varying(16) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    evidence_refs jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT ck_installation_milestones_position CHECK ((("position" >= 1) AND ("position" <= 8))),
    CONSTRAINT ck_installation_milestones_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying])::text[])))
);

CREATE TABLE public.installation_submissions (
    id uuid NOT NULL,
    milestone_id uuid NOT NULL,
    submitted_by uuid NOT NULL,
    note text,
    asset_ids jsonb NOT NULL,
    status character varying(16) DEFAULT 'waiting'::character varying NOT NULL,
    return_reason text,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_installation_submission_assets CHECK (((jsonb_array_length(asset_ids) >= 1) AND (jsonb_array_length(asset_ids) <= 6))),
    CONSTRAINT ck_installation_submission_status CHECK (((status)::text = ANY ((ARRAY['waiting'::character varying, 'approved'::character varying, 'returned'::character varying])::text[])))
);

CREATE TABLE public.installations (
    id uuid NOT NULL,
    accepted_revision_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cancelled_at timestamp with time zone,
    cancelled_by uuid
);

CREATE TABLE public.inverters (
    product_id uuid NOT NULL,
    category character varying(16),
    capacity_kw numeric(10,3),
    mppt_count integer,
    connectivity jsonb,
    warranty_years numeric(6,2),
    warranty_details text,
    compatibility_notes text,
    compatibility_source_url text,
    manual_urls jsonb,
    manufacturer_document_urls jsonb,
    error_code_reference_urls jsonb,
    CONSTRAINT ck_inverters_capacity CHECK ((capacity_kw > (0)::numeric)),
    CONSTRAINT ck_inverters_category CHECK (((category)::text = ANY ((ARRAY['on_grid'::character varying, 'off_grid'::character varying, 'hybrid'::character varying])::text[]))),
    CONSTRAINT ck_inverters_compatibility_source CHECK (((compatibility_notes IS NULL) OR ((compatibility_source_url IS NOT NULL) AND (length(TRIM(BOTH FROM compatibility_source_url)) > 0)))),
    CONSTRAINT ck_inverters_mppt_count CHECK ((mppt_count >= 0)),
    CONSTRAINT ck_inverters_warranty CHECK ((warranty_years >= (0)::numeric))
);

CREATE TABLE public.media_assets (
    id uuid NOT NULL,
    provider character varying(32) NOT NULL,
    provider_file_id character varying(255) NOT NULL,
    owner_user_id uuid NOT NULL,
    category character varying(32) NOT NULL,
    parent_kind character varying(32) NOT NULL,
    parent_id uuid NOT NULL,
    visibility character varying(16) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    public_url text,
    CONSTRAINT ck_media_assets_category_parent CHECK (((((category)::text = ANY ((ARRAY['product_image'::character varying, 'product_datasheet'::character varying])::text[])) AND ((parent_kind)::text = 'product'::text)) OR (((category)::text = ANY ((ARRAY['company_logo'::character varying, 'company_credential_document'::character varying, 'promotion_image'::character varying])::text[])) AND ((parent_kind)::text = 'company'::text)) OR (((category)::text = ANY ((ARRAY['installation_gallery'::character varying, 'installation_evidence'::character varying])::text[])) AND ((parent_kind)::text = 'installation'::text)) OR (((category)::text = 'quotation_document'::text) AND ((parent_kind)::text = 'quotation_revision'::text)) OR (((category)::text = 'support_evidence'::text) AND ((parent_kind)::text = 'support_case'::text)))),
    CONSTRAINT ck_media_assets_category_visibility CHECK (((((category)::text = ANY ((ARRAY['product_image'::character varying, 'company_logo'::character varying, 'installation_gallery'::character varying, 'product_datasheet'::character varying, 'promotion_image'::character varying])::text[])) AND ((visibility)::text = 'public'::text)) OR (((category)::text = ANY ((ARRAY['company_credential_document'::character varying, 'quotation_document'::character varying, 'installation_evidence'::character varying, 'support_evidence'::character varying])::text[])) AND ((visibility)::text = 'private'::text)))),
    CONSTRAINT ck_media_assets_provider CHECK ((length(TRIM(BOTH FROM provider)) > 0)),
    CONSTRAINT ck_media_assets_provider_file_id CHECK ((length(TRIM(BOTH FROM provider_file_id)) > 0)),
    CONSTRAINT ck_media_assets_public_url CHECK ((((visibility)::text = 'public'::text) OR (public_url IS NULL)))
);

CREATE TABLE public.messages (
    id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    sender character varying(8) NOT NULL,
    sender_id uuid,
    body text DEFAULT ''::text NOT NULL,
    file_id character varying(32),
    file_type character varying(64),
    file_name character varying(200),
    event_key character varying(200),
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT messages_sender_check CHECK (((sender)::text = ANY ((ARRAY['staff'::character varying, 'person'::character varying, 'system'::character varying])::text[])))
);

CREATE TABLE public.notification_preferences (
    user_id uuid NOT NULL,
    reminders_enabled boolean DEFAULT true NOT NULL,
    email_enabled boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    muted_kinds text[] DEFAULT '{message.received}'::text[] NOT NULL,
    muted_screen_kinds text[] DEFAULT '{}'::text[] NOT NULL
);

CREATE TABLE public.notifications (
    id uuid NOT NULL,
    recipient_id uuid NOT NULL,
    kind character varying(64) NOT NULL,
    title character varying(200) NOT NULL,
    body text NOT NULL,
    target_kind character varying(64),
    target_id uuid,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    dedupe_key character varying(255),
    target_apps text[] DEFAULT '{}'::text[] NOT NULL
);

CREATE TABLE public.outbox_events (
    id uuid NOT NULL,
    event_key character varying(200) NOT NULL,
    event_type character varying(64) NOT NULL,
    aggregate_kind character varying(64) NOT NULL,
    aggregate_id uuid NOT NULL,
    payload jsonb NOT NULL,
    status character varying(16) DEFAULT 'pending'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    dispatched_at timestamp with time zone,
    CONSTRAINT ck_outbox_events_attempts CHECK ((attempts >= 0)),
    CONSTRAINT ck_outbox_events_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'delivered'::character varying, 'failed'::character varying])::text[])))
);

CREATE TABLE public.panels (
    product_id uuid NOT NULL,
    wattage_w numeric(10,3),
    efficiency_percent numeric(6,3),
    cell_type character varying(100),
    voltage_at_max_power_v numeric(10,3),
    open_circuit_voltage_v numeric(10,3),
    current_at_max_power_a numeric(10,3),
    short_circuit_current_a numeric(10,3),
    product_warranty_years numeric(6,2),
    performance_warranty_years numeric(6,2),
    warranty_details text,
    country_of_manufacture character varying(100),
    CONSTRAINT ck_panels_efficiency CHECK (((efficiency_percent > (0)::numeric) AND (efficiency_percent <= (100)::numeric))),
    CONSTRAINT ck_panels_imp CHECK ((current_at_max_power_a > (0)::numeric)),
    CONSTRAINT ck_panels_isc CHECK ((short_circuit_current_a > (0)::numeric)),
    CONSTRAINT ck_panels_performance_warranty CHECK ((performance_warranty_years >= (0)::numeric)),
    CONSTRAINT ck_panels_product_warranty CHECK ((product_warranty_years >= (0)::numeric)),
    CONSTRAINT ck_panels_vmp CHECK ((voltage_at_max_power_v > (0)::numeric)),
    CONSTRAINT ck_panels_voc CHECK ((open_circuit_voltage_v > (0)::numeric)),
    CONSTRAINT ck_panels_wattage CHECK ((wattage_w > (0)::numeric))
);

CREATE TABLE public.product_sources (
    id uuid NOT NULL,
    product_id uuid NOT NULL,
    source_url text NOT NULL,
    source_title text,
    specifications jsonb NOT NULL,
    retrieved_at timestamp with time zone NOT NULL,
    verified_at timestamp with time zone,
    CONSTRAINT ck_product_sources_dates CHECK ((verified_at >= retrieved_at)),
    CONSTRAINT ck_product_sources_specifications CHECK (((jsonb_typeof(specifications) = 'object'::text) AND (specifications <> '{}'::jsonb))),
    CONSTRAINT ck_product_sources_url CHECK ((length(TRIM(BOTH FROM source_url)) > 0))
);

CREATE TABLE public.products (
    id uuid NOT NULL,
    kind character varying(16) NOT NULL,
    brand character varying(255) NOT NULL,
    model character varying(255) NOT NULL,
    image_urls jsonb,
    datasheet_urls jsonb,
    source_url text,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_archived boolean DEFAULT false NOT NULL,
    owner_company_id uuid NOT NULL,
    indicative_price numeric(18,2),
    currency character varying(3),
    is_demo_price boolean DEFAULT false NOT NULL,
    company_claim text,
    CONSTRAINT ck_products_brand CHECK ((length(TRIM(BOTH FROM brand)) > 0)),
    CONSTRAINT ck_products_kind CHECK (((kind)::text = ANY ((ARRAY['panel'::character varying, 'inverter'::character varying])::text[]))),
    CONSTRAINT ck_products_model CHECK ((length(TRIM(BOTH FROM model)) > 0)),
    CONSTRAINT ck_products_price CHECK ((indicative_price >= (0)::numeric)),
    CONSTRAINT ck_products_price_currency CHECK ((((indicative_price IS NULL) AND (currency IS NULL)) OR ((indicative_price IS NOT NULL) AND ((currency)::text ~ '^[A-Z]{3}$'::text))))
);

CREATE TABLE public.promotions (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    image_url text,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    is_archived boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_promotions_title CHECK ((length(TRIM(BOTH FROM title)) > 0)),
    CONSTRAINT ck_promotions_window CHECK (((starts_at IS NULL) OR (ends_at IS NULL) OR (ends_at > starts_at)))
);

CREATE TABLE public.quotation_exports (
    id uuid NOT NULL,
    revision_id uuid NOT NULL,
    requester_id uuid NOT NULL,
    status character varying(16) DEFAULT 'pending'::character varying NOT NULL,
    file_id character varying(32),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ready_at timestamp with time zone,
    CONSTRAINT ck_quotation_exports_file CHECK ((((status)::text = 'ready'::text) = (file_id IS NOT NULL))),
    CONSTRAINT ck_quotation_exports_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'ready'::character varying])::text[])))
);

CREATE TABLE public.quotation_line_items (
    id uuid NOT NULL,
    revision_id uuid NOT NULL,
    "position" integer NOT NULL,
    description text NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(18,2) NOT NULL,
    line_total numeric(18,2),
    kind character varying(16) DEFAULT 'charge'::character varying NOT NULL,
    product_id uuid,
    product_snapshot jsonb,
    CONSTRAINT ck_quotation_line_kind_product CHECK (((((kind)::text = 'equipment'::text) AND (product_id IS NOT NULL)) OR (((kind)::text = 'charge'::text) AND (product_id IS NULL)))),
    CONSTRAINT ck_quotation_line_position CHECK (("position" > 0)),
    CONSTRAINT ck_quotation_line_quantity CHECK ((quantity > (0)::numeric)),
    CONSTRAINT ck_quotation_line_total CHECK ((line_total >= (0)::numeric)),
    CONSTRAINT ck_quotation_line_unit_price CHECK ((unit_price >= (0)::numeric))
);

CREATE TABLE public.quotation_payments (
    id uuid NOT NULL,
    revision_id uuid,
    amount numeric(18,2) NOT NULL,
    paid_on date NOT NULL,
    method character varying(16) NOT NULL,
    reference character varying(100),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    visit_id uuid,
    CONSTRAINT ck_quotation_payments_amount CHECK ((amount > (0)::numeric)),
    CONSTRAINT ck_quotation_payments_bill CHECK ((num_nonnulls(revision_id, visit_id) = 1)),
    CONSTRAINT ck_quotation_payments_method CHECK (((method)::text = ANY ((ARRAY['cash'::character varying, 'bank_transfer'::character varying, 'cheque'::character varying])::text[])))
);

CREATE TABLE public.quotation_requests (
    id uuid NOT NULL,
    customer_id uuid NOT NULL,
    saved_estimate_id uuid,
    requirements jsonb NOT NULL,
    status character varying(16) DEFAULT 'submitted'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    idempotency_key uuid,
    submission_fingerprint character varying(64),
    submission_response jsonb,
    CONSTRAINT ck_quotation_request_idempotency CHECK ((((idempotency_key IS NULL) AND (submission_fingerprint IS NULL) AND (submission_response IS NULL)) OR ((idempotency_key IS NOT NULL) AND ((submission_fingerprint)::text ~ '^[0-9a-f]{64}$'::text) AND (jsonb_typeof(submission_response) = 'object'::text)))),
    CONSTRAINT ck_quotation_requests_requirements CHECK (((jsonb_typeof(requirements) = 'object'::text) AND (requirements <> '{}'::jsonb))),
    CONSTRAINT ck_quotation_requests_status CHECK (((status)::text = ANY ((ARRAY['submitted'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[])))
);

CREATE TABLE public.quotation_revisions (
    id uuid NOT NULL,
    quotation_id uuid NOT NULL,
    revision_number integer NOT NULL,
    status character varying(16) NOT NULL,
    currency character varying(3) NOT NULL,
    subtotal numeric(18,2),
    discount numeric(18,2),
    tax numeric(18,2),
    total numeric(18,2),
    sent_at timestamp with time zone,
    valid_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    discount_kind character varying(8) DEFAULT 'none'::character varying NOT NULL,
    discount_value numeric(18,2) DEFAULT 0.00 NOT NULL,
    tax_rate_percent numeric(5,2) DEFAULT 0.00 NOT NULL,
    capacity_kwp numeric(10,3),
    warranty_terms text,
    exclusions text,
    validity_days integer,
    notes text,
    request_id uuid NOT NULL,
    advance_percent numeric(5,2) DEFAULT 50,
    CONSTRAINT ck_quotation_advance_percent CHECK (((advance_percent >= (0)::numeric) AND (advance_percent <= (100)::numeric))),
    CONSTRAINT ck_quotation_capacity_kwp CHECK ((capacity_kwp > (0)::numeric)),
    CONSTRAINT ck_quotation_discount_kind CHECK (((discount_kind)::text = ANY ((ARRAY['none'::character varying, 'fixed'::character varying, 'percent'::character varying])::text[]))),
    CONSTRAINT ck_quotation_discount_value CHECK ((discount_value >= (0)::numeric)),
    CONSTRAINT ck_quotation_exclusions CHECK (((length(TRIM(BOTH FROM exclusions)) >= 1) AND (length(TRIM(BOTH FROM exclusions)) <= 2000))),
    CONSTRAINT ck_quotation_notes CHECK ((length(notes) <= 4000)),
    CONSTRAINT ck_quotation_revision_number CHECK ((revision_number > 0)),
    CONSTRAINT ck_quotation_revision_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'sent'::character varying, 'revised'::character varying, 'accepted'::character varying, 'declined'::character varying, 'expired'::character varying, 'withdrawn'::character varying])::text[]))),
    CONSTRAINT ck_quotation_revision_validity CHECK ((((sent_at IS NULL) AND (valid_until IS NULL)) OR ((sent_at IS NOT NULL) AND (valid_until > sent_at) AND (valid_until <= (sent_at + '90 days'::interval))))),
    CONSTRAINT ck_quotation_tax_rate CHECK (((tax_rate_percent >= (0)::numeric) AND (tax_rate_percent <= (100)::numeric))),
    CONSTRAINT ck_quotation_validity_days CHECK (((validity_days >= 1) AND (validity_days <= 90))),
    CONSTRAINT ck_quotation_warranty_terms CHECK (((length(TRIM(BOTH FROM warranty_terms)) >= 1) AND (length(TRIM(BOTH FROM warranty_terms)) <= 2000)))
);

CREATE TABLE public.quotations (
    id uuid NOT NULL,
    delivery_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.request_deliveries (
    id uuid NOT NULL,
    request_id uuid NOT NULL,
    company_id uuid NOT NULL,
    status character varying(16) DEFAULT 'submitted'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    viewed_at timestamp with time zone,
    CONSTRAINT ck_request_deliveries_status CHECK (((status)::text = ANY ((ARRAY['submitted'::character varying, 'viewed'::character varying, 'responding'::character varying, 'closed'::character varying, 'cancelled'::character varying])::text[])))
);

CREATE TABLE public.request_delivery_notes (
    id uuid NOT NULL,
    delivery_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_request_delivery_notes_body CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000)))
);

CREATE TABLE public.saved_estimates (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    config_version_id uuid NOT NULL,
    input_snapshot jsonb NOT NULL,
    configuration_snapshot jsonb NOT NULL,
    result_snapshot jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_saved_estimates_configuration CHECK (((jsonb_typeof(configuration_snapshot) = 'object'::text) AND (configuration_snapshot ?& ARRAY['assumptions'::text, 'sourceMetadata'::text, 'scenario'::text, 'version'::text, 'publishedAt'::text]))),
    CONSTRAINT ck_saved_estimates_inputs CHECK (((jsonb_typeof(input_snapshot) = 'object'::text) AND (input_snapshot <> '{}'::jsonb))),
    CONSTRAINT ck_saved_estimates_result CHECK (((jsonb_typeof(result_snapshot) = 'object'::text) AND (result_snapshot ?& ARRAY['sizing'::text, 'financial'::text, 'sources'::text])))
);

CREATE TABLE public.session (
    id text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    token text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone NOT NULL,
    ip_address text,
    user_agent text,
    user_id text NOT NULL
);

CREATE TABLE public.site_visit_events (
    id uuid NOT NULL,
    visit_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    action character varying(32) NOT NULL,
    from_status character varying(24),
    to_status character varying(24) NOT NULL,
    reason text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.site_visit_evidence (
    id uuid NOT NULL,
    visit_id uuid NOT NULL,
    asset_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.site_visit_helpers (
    visit_id uuid NOT NULL,
    technician_id uuid NOT NULL
);

CREATE TABLE public.site_visit_notes (
    id uuid NOT NULL,
    visit_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.site_visit_slots (
    id uuid NOT NULL,
    visit_id uuid NOT NULL,
    "position" integer NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    kind character varying(16) NOT NULL,
    CONSTRAINT ck_site_visit_slots_kind CHECK (((kind)::text = ANY ((ARRAY['preferred'::character varying, 'proposed'::character varying])::text[]))),
    CONSTRAINT ck_site_visit_slots_order CHECK ((ends_at > starts_at)),
    CONSTRAINT ck_site_visit_slots_position CHECK ((("position" >= 1) AND ("position" <= 3)))
);

CREATE TABLE public.site_visits (
    id uuid NOT NULL,
    installation_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    status character varying(24) NOT NULL,
    timezone character varying(64) NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    technician_id uuid,
    confirmed_starts_at timestamp with time zone,
    confirmed_ends_at timestamp with time zone,
    completed_at timestamp with time zone,
    completed_by uuid,
    completion_summary text,
    purpose character varying(16) DEFAULT 'survey'::character varying NOT NULL,
    outcome character varying(24),
    support_case_id uuid,
    includes_installation boolean DEFAULT false NOT NULL,
    charge numeric(18,2),
    CONSTRAINT ck_site_visits_charge CHECK ((charge > (0)::numeric)),
    CONSTRAINT ck_site_visits_completion CHECK ((((status)::text = 'completed'::text) = ((completed_at IS NOT NULL) AND (completed_by IS NOT NULL)))),
    CONSTRAINT ck_site_visits_outcome CHECK (((outcome)::text = ANY ((ARRAY['completed'::character varying, 'customer_unavailable'::character varying, 'follow_up_needed'::character varying])::text[]))),
    CONSTRAINT ck_site_visits_purpose CHECK (((purpose)::text = ANY ((ARRAY['survey'::character varying, 'delivery'::character varying, 'installation'::character varying, 'inspection'::character varying, 'commissioning'::character varying, 'handover'::character varying, 'repair'::character varying])::text[]))),
    CONSTRAINT ck_site_visits_status CHECK (((status)::text = ANY ((ARRAY['confirmed'::character varying, 'cancelled'::character varying, 'completed'::character varying])::text[])))
);

CREATE TABLE public.support_case_assignments (
    id uuid NOT NULL,
    case_id uuid NOT NULL,
    technician_id uuid NOT NULL,
    assigned_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.support_case_attachments (
    id uuid NOT NULL,
    case_id uuid NOT NULL,
    asset_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.support_case_updates (
    id uuid NOT NULL,
    case_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    actor_role character varying(16) NOT NULL,
    kind character varying(16) NOT NULL,
    from_status character varying(16),
    to_status character varying(16),
    body text,
    shared boolean NOT NULL,
    subject_id uuid,
    idempotency_key uuid,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT ck_support_update_kind CHECK (((kind)::text = ANY ((ARRAY['message'::character varying, 'status'::character varying, 'assigned'::character varying, 'unassigned'::character varying])::text[]))),
    CONSTRAINT ck_support_update_role CHECK (((actor_role)::text = ANY ((ARRAY['customer'::character varying, 'staff'::character varying, 'technician'::character varying])::text[])))
);

CREATE TABLE public.support_cases (
    id uuid NOT NULL,
    customer_id uuid NOT NULL,
    company_id uuid NOT NULL,
    installation_id uuid NOT NULL,
    product_id uuid,
    symptom text NOT NULL,
    observed_code character varying(64),
    unsafe_now boolean NOT NULL,
    status character varying(16) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    opened_by uuid,
    CONSTRAINT ck_support_status CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'resolved'::character varying, 'closed'::character varying])::text[]))),
    CONSTRAINT ck_support_symptom CHECK ((length(TRIM(BOTH FROM symptom)) > 0))
);

CREATE TABLE public.support_saved_replies (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    title character varying(80) NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT support_saved_replies_body_check CHECK ((length(TRIM(BOTH FROM body)) > 0)),
    CONSTRAINT support_saved_replies_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0))
);

CREATE TABLE public.technician_leave (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    technician_id uuid NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_technician_leave_order CHECK ((ends_on >= starts_on))
);

CREATE TABLE public.troubleshooting_references (
    id uuid NOT NULL,
    product_id uuid NOT NULL,
    code character varying(64),
    title character varying(200) NOT NULL,
    steps jsonb NOT NULL,
    safety_level character varying(24) NOT NULL,
    hazard_warning text,
    source_title character varying(300) NOT NULL,
    source_url text NOT NULL,
    source_page character varying(64),
    verified_on timestamp with time zone,
    is_sample boolean NOT NULL,
    status character varying(16) NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_troubleshooting_hazard_warning CHECK ((((safety_level)::text <> 'hazard'::text) OR (length(TRIM(BOTH FROM COALESCE(hazard_warning, ''::text))) > 0))),
    CONSTRAINT ck_troubleshooting_published_sourced CHECK ((((status)::text <> 'published'::text) OR ((length(TRIM(BOTH FROM source_url)) > 0) AND (verified_on IS NOT NULL) AND (length(TRIM(BOTH FROM source_title)) > 0)))),
    CONSTRAINT ck_troubleshooting_safety CHECK (((safety_level)::text = ANY ((ARRAY['safe_observation'::character varying, 'hazard'::character varying])::text[]))),
    CONSTRAINT ck_troubleshooting_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'archived'::character varying])::text[]))),
    CONSTRAINT ck_troubleshooting_steps CHECK (((jsonb_typeof(steps) = 'array'::text) AND ((jsonb_array_length(steps) >= 1) AND (jsonb_array_length(steps) <= 10))))
);

CREATE TABLE public."user" (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    email_verified boolean DEFAULT false NOT NULL,
    image text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.verification (
    id text NOT NULL,
    identifier text NOT NULL,
    value text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.account
    ADD CONSTRAINT account_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT app_users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.clerk_lifecycle_events
    ADD CONSTRAINT clerk_lifecycle_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.company_invites
    ADD CONSTRAINT company_invites_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.company_memberships
    ADD CONSTRAINT company_memberships_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.company_quotation_defaults
    ADD CONSTRAINT company_quotation_defaults_pkey PRIMARY KEY (company_id);

ALTER TABLE ONLY public.company_reviews
    ADD CONSTRAINT company_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.education_categories
    ADD CONSTRAINT education_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.email_deliveries
    ADD CONSTRAINT email_deliveries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.estimator_config_versions
    ADD CONSTRAINT estimator_config_versions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT ex_site_visits_technician_overlap EXCLUDE USING gist (technician_id WITH =, tstzrange(confirmed_starts_at, confirmed_ends_at) WITH &&) WHERE (((status)::text = 'confirmed'::text));

ALTER TABLE ONLY public.favourites
    ADD CONSTRAINT favourites_pkey PRIMARY KEY (user_id, product_id);

ALTER TABLE ONLY public.installation_assignments
    ADD CONSTRAINT installation_assignments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.installation_internal_notes
    ADD CONSTRAINT installation_internal_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.installation_milestone_events
    ADD CONSTRAINT installation_milestone_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.installation_milestones
    ADD CONSTRAINT installation_milestones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.installation_submissions
    ADD CONSTRAINT installation_submissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.installations
    ADD CONSTRAINT installations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.inverters
    ADD CONSTRAINT inverters_pkey PRIMARY KEY (product_id);

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT media_assets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_event_key_key UNIQUE (event_key);

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.notification_preferences
    ADD CONSTRAINT notification_preferences_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.outbox_events
    ADD CONSTRAINT outbox_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.panels
    ADD CONSTRAINT panels_pkey PRIMARY KEY (product_id);

ALTER TABLE ONLY public.product_sources
    ADD CONSTRAINT product_sources_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT promotions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_exports
    ADD CONSTRAINT quotation_exports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_line_items
    ADD CONSTRAINT quotation_line_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_payments
    ADD CONSTRAINT quotation_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_revisions
    ADD CONSTRAINT quotation_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.request_deliveries
    ADD CONSTRAINT request_deliveries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.request_delivery_notes
    ADD CONSTRAINT request_delivery_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.saved_estimates
    ADD CONSTRAINT saved_estimates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_token_unique UNIQUE (token);

ALTER TABLE ONLY public.site_visit_events
    ADD CONSTRAINT site_visit_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_visit_evidence
    ADD CONSTRAINT site_visit_evidence_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_visit_helpers
    ADD CONSTRAINT site_visit_helpers_pkey PRIMARY KEY (visit_id, technician_id);

ALTER TABLE ONLY public.site_visit_notes
    ADD CONSTRAINT site_visit_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_visit_slots
    ADD CONSTRAINT site_visit_slots_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT site_visits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_case_assignments
    ADD CONSTRAINT support_case_assignments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_case_attachments
    ADD CONSTRAINT support_case_attachments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_case_updates
    ADD CONSTRAINT support_case_updates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.support_saved_replies
    ADD CONSTRAINT support_saved_replies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.technician_leave
    ADD CONSTRAINT technician_leave_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.troubleshooting_references
    ADD CONSTRAINT troubleshooting_references_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT uq_app_users_clerk_subject UNIQUE (clerk_subject);

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT uq_articles_slug UNIQUE (slug);

ALTER TABLE ONLY public.company_invites
    ADD CONSTRAINT uq_company_invites_code_hash UNIQUE (code_hash);

ALTER TABLE ONLY public.company_memberships
    ADD CONSTRAINT uq_company_memberships_user_company UNIQUE (user_id, company_id);

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT uq_conversations_person UNIQUE (company_id, person_id);

ALTER TABLE ONLY public.education_categories
    ADD CONSTRAINT uq_education_categories_slug UNIQUE (slug);

ALTER TABLE ONLY public.email_deliveries
    ADD CONSTRAINT uq_email_deliveries_dedupe_key UNIQUE (dedupe_key);

ALTER TABLE ONLY public.estimator_config_versions
    ADD CONSTRAINT uq_estimator_config_scenario_version UNIQUE (scenario, version);

ALTER TABLE ONLY public.installation_assignments
    ADD CONSTRAINT uq_installation_assignments_pair UNIQUE (installation_id, technician_id);

ALTER TABLE ONLY public.installation_milestones
    ADD CONSTRAINT uq_installation_milestone_kind UNIQUE (installation_id, kind);

ALTER TABLE ONLY public.installation_milestones
    ADD CONSTRAINT uq_installation_milestone_position UNIQUE (installation_id, "position");

ALTER TABLE ONLY public.installations
    ADD CONSTRAINT uq_installations_accepted_revision UNIQUE (accepted_revision_id);

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT uq_media_assets_provider_file UNIQUE (provider, provider_file_id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT uq_notifications_dedupe_key UNIQUE (dedupe_key);

ALTER TABLE ONLY public.outbox_events
    ADD CONSTRAINT uq_outbox_events_event_key UNIQUE (event_key);

ALTER TABLE ONLY public.quotation_exports
    ADD CONSTRAINT uq_quotation_exports_revision_user UNIQUE (revision_id, requester_id);

ALTER TABLE ONLY public.quotation_line_items
    ADD CONSTRAINT uq_quotation_line_position UNIQUE (revision_id, "position");

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT uq_quotation_request_customer_key UNIQUE (customer_id, idempotency_key);

ALTER TABLE ONLY public.quotation_revisions
    ADD CONSTRAINT uq_quotation_revision_number UNIQUE (quotation_id, revision_number);

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT uq_quotations_delivery UNIQUE (delivery_id);

ALTER TABLE ONLY public.request_deliveries
    ADD CONSTRAINT uq_request_delivery_company UNIQUE (request_id, company_id);

ALTER TABLE ONLY public.site_visit_evidence
    ADD CONSTRAINT uq_site_visit_evidence_asset UNIQUE (asset_id);

ALTER TABLE ONLY public.site_visit_slots
    ADD CONSTRAINT uq_site_visit_slots_position UNIQUE (visit_id, kind, "position");

ALTER TABLE ONLY public.support_case_assignments
    ADD CONSTRAINT uq_support_assignment_pair UNIQUE (case_id, technician_id);

ALTER TABLE ONLY public.support_case_attachments
    ADD CONSTRAINT uq_support_attachment_asset UNIQUE (asset_id);

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_email_unique UNIQUE (email);

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.verification
    ADD CONSTRAINT verification_pkey PRIMARY KEY (id);

CREATE INDEX "account_userId_idx" ON public.account USING btree (user_id);

CREATE INDEX ix_articles_category_status ON public.articles USING btree (category_id, status);

CREATE INDEX ix_articles_search ON public.articles USING gin (search);

CREATE INDEX ix_audit_events_company_id ON public.audit_events USING btree (company_id);

CREATE INDEX ix_companies_status_created ON public.companies USING btree (publication_status, created_at, id);

CREATE INDEX ix_companies_status_name ON public.companies USING btree (publication_status, name, id);

CREATE INDEX ix_company_invites_company_id ON public.company_invites USING btree (company_id);

CREATE INDEX ix_company_memberships_company_id ON public.company_memberships USING btree (company_id);

CREATE INDEX ix_company_reviews_company_id ON public.company_reviews USING btree (company_id);

CREATE INDEX ix_favourites_product_id ON public.favourites USING btree (product_id);

CREATE INDEX ix_installation_assignments_installation_id ON public.installation_assignments USING btree (installation_id);

CREATE INDEX ix_installation_assignments_technician_id ON public.installation_assignments USING btree (technician_id);

CREATE INDEX ix_installation_internal_notes_installation ON public.installation_internal_notes USING btree (installation_id);

CREATE INDEX ix_installation_milestone_events_milestone_id ON public.installation_milestone_events USING btree (milestone_id);

CREATE INDEX ix_installation_submissions_milestone_id ON public.installation_submissions USING btree (milestone_id);

CREATE INDEX ix_inverters_category_capacity ON public.inverters USING btree (category, capacity_kw);

CREATE INDEX ix_media_assets_owner_user_id ON public.media_assets USING btree (owner_user_id);

CREATE INDEX ix_media_assets_parent ON public.media_assets USING btree (parent_kind, parent_id);

CREATE INDEX ix_messages_conversation ON public.messages USING btree (conversation_id, created_at);

CREATE INDEX ix_notifications_recipient_created ON public.notifications USING btree (recipient_id, created_at, id);

CREATE INDEX ix_notifications_unread ON public.notifications USING btree (recipient_id) WHERE (read_at IS NULL);

CREATE INDEX ix_outbox_events_status_created ON public.outbox_events USING btree (status, created_at);

CREATE INDEX ix_panels_efficiency_percent ON public.panels USING btree (efficiency_percent);

CREATE INDEX ix_panels_wattage_w ON public.panels USING btree (wattage_w);

CREATE INDEX ix_product_sources_product_id ON public.product_sources USING btree (product_id);

CREATE INDEX ix_products_brand_trgm ON public.products USING gin (lower((brand)::text) public.gin_trgm_ops);

CREATE INDEX ix_products_model_trgm ON public.products USING gin (lower((model)::text) public.gin_trgm_ops);

CREATE INDEX ix_products_owner_company_id ON public.products USING btree (owner_company_id);

CREATE INDEX ix_products_visible_order ON public.products USING btree (kind, is_archived, brand, model, id);

CREATE INDEX ix_promotions_company_id ON public.promotions USING btree (company_id);

CREATE INDEX ix_quotation_line_items_revision ON public.quotation_line_items USING btree (revision_id);

CREATE INDEX ix_quotation_payments_revision ON public.quotation_payments USING btree (revision_id);

CREATE INDEX ix_quotation_payments_visit ON public.quotation_payments USING btree (visit_id);

CREATE INDEX ix_quotation_requests_customer_id ON public.quotation_requests USING btree (customer_id);

CREATE INDEX ix_quotation_revisions_quotation_created ON public.quotation_revisions USING btree (quotation_id, created_at);

CREATE INDEX ix_request_deliveries_company_status ON public.request_deliveries USING btree (company_id, status);

CREATE INDEX ix_request_delivery_notes_order ON public.request_delivery_notes USING btree (delivery_id, created_at, id);

CREATE INDEX ix_saved_estimates_user_id ON public.saved_estimates USING btree (user_id);

CREATE INDEX ix_site_visit_events_visit_id ON public.site_visit_events USING btree (visit_id);

CREATE INDEX ix_site_visit_evidence_visit_id ON public.site_visit_evidence USING btree (visit_id);

CREATE INDEX ix_site_visit_notes_visit_id ON public.site_visit_notes USING btree (visit_id);

CREATE INDEX ix_site_visit_slots_visit_id ON public.site_visit_slots USING btree (visit_id);

CREATE INDEX ix_site_visits_installation_id ON public.site_visits USING btree (installation_id);

CREATE INDEX ix_site_visits_support_case_id ON public.site_visits USING btree (support_case_id) WHERE (support_case_id IS NOT NULL);

CREATE INDEX ix_support_case_assignments_case_id ON public.support_case_assignments USING btree (case_id);

CREATE INDEX ix_support_case_assignments_technician_id ON public.support_case_assignments USING btree (technician_id);

CREATE INDEX ix_support_case_attachments_case_id ON public.support_case_attachments USING btree (case_id);

CREATE INDEX ix_support_case_updates_case_id ON public.support_case_updates USING btree (case_id);

CREATE INDEX ix_support_cases_company_status ON public.support_cases USING btree (company_id, status);

CREATE INDEX ix_support_cases_customer_id ON public.support_cases USING btree (customer_id);

CREATE INDEX ix_support_saved_replies_company_id ON public.support_saved_replies USING btree (company_id);

CREATE INDEX ix_technician_leave_company ON public.technician_leave USING btree (company_id, ends_on);

CREATE INDEX ix_troubleshooting_product_status ON public.troubleshooting_references USING btree (product_id, status);

CREATE INDEX "session_userId_idx" ON public.session USING btree (user_id);

CREATE UNIQUE INDEX uq_installation_submission_waiting ON public.installation_submissions USING btree (milestone_id) WHERE ((status)::text = 'waiting'::text);

CREATE UNIQUE INDEX uq_quotation_revisions_one_accepted_request ON public.quotation_revisions USING btree (request_id) WHERE ((status)::text = 'accepted'::text);

CREATE UNIQUE INDEX uq_site_visits_one_open ON public.site_visits USING btree (installation_id) WHERE ((status)::text = ANY ((ARRAY['requested'::character varying, 'alternatives_offered'::character varying])::text[]));

CREATE UNIQUE INDEX uq_support_update_idempotency ON public.support_case_updates USING btree (case_id, actor_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);

CREATE INDEX verification_identifier_idx ON public.verification USING btree (identifier);

CREATE TRIGGER trg_estimator_config_immutable BEFORE DELETE OR UPDATE ON public.estimator_config_versions FOR EACH ROW EXECUTE FUNCTION public.prevent_published_estimator_config_change();

CREATE TRIGGER trg_quotation_delivery_fixed BEFORE UPDATE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.prevent_quotation_reparent();

CREATE TRIGGER trg_quotation_line_immutable BEFORE INSERT OR DELETE OR UPDATE ON public.quotation_line_items FOR EACH ROW EXECUTE FUNCTION public.prevent_sent_line_mutation();

CREATE TRIGGER trg_quotation_revision_immutable BEFORE DELETE OR UPDATE ON public.quotation_revisions FOR EACH ROW EXECUTE FUNCTION public.prevent_sent_revision_mutation();

CREATE TRIGGER trg_request_delivery_request_fixed BEFORE UPDATE ON public.request_deliveries FOR EACH ROW EXECUTE FUNCTION public.prevent_delivery_reparent();

CREATE TRIGGER trg_revision_request_matches BEFORE INSERT OR UPDATE ON public.quotation_revisions FOR EACH ROW EXECUTE FUNCTION public.enforce_revision_request();

ALTER TABLE ONLY public.account
    ADD CONSTRAINT account_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.education_categories(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_memberships
    ADD CONSTRAINT company_memberships_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_memberships
    ADD CONSTRAINT company_memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_quotation_defaults
    ADD CONSTRAINT company_quotation_defaults_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.company_reviews
    ADD CONSTRAINT company_reviews_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_reviews
    ADD CONSTRAINT company_reviews_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.favourites
    ADD CONSTRAINT favourites_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.favourites
    ADD CONSTRAINT favourites_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT fk_articles_reviewer FOREIGN KEY (reviewer_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_invites
    ADD CONSTRAINT fk_company_invites_company FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_invites
    ADD CONSTRAINT fk_company_invites_creator FOREIGN KEY (created_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.company_invites
    ADD CONSTRAINT fk_company_invites_user FOREIGN KEY (used_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.email_deliveries
    ADD CONSTRAINT fk_email_deliveries_recipient FOREIGN KEY (recipient_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.notification_preferences
    ADD CONSTRAINT fk_notification_preferences_user FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT fk_products_owner_company FOREIGN KEY (owner_company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT fk_promotions_company FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_exports
    ADD CONSTRAINT fk_quotation_exports_requester FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_exports
    ADD CONSTRAINT fk_quotation_exports_revision FOREIGN KEY (revision_id) REFERENCES public.quotation_revisions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_line_items
    ADD CONSTRAINT fk_quotation_line_items_product FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_payments
    ADD CONSTRAINT fk_quotation_payments_revision FOREIGN KEY (revision_id) REFERENCES public.quotation_revisions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_payments
    ADD CONSTRAINT fk_quotation_payments_visit FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_revisions
    ADD CONSTRAINT fk_quotation_revisions_request FOREIGN KEY (request_id) REFERENCES public.quotation_requests(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT fk_site_visits_completed_by FOREIGN KEY (completed_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT fk_site_visits_technician FOREIGN KEY (technician_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_assignments
    ADD CONSTRAINT installation_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_assignments
    ADD CONSTRAINT installation_assignments_installation_id_fkey FOREIGN KEY (installation_id) REFERENCES public.installations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_assignments
    ADD CONSTRAINT installation_assignments_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_internal_notes
    ADD CONSTRAINT installation_internal_notes_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_internal_notes
    ADD CONSTRAINT installation_internal_notes_installation_id_fkey FOREIGN KEY (installation_id) REFERENCES public.installations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_milestone_events
    ADD CONSTRAINT installation_milestone_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_milestone_events
    ADD CONSTRAINT installation_milestone_events_milestone_id_fkey FOREIGN KEY (milestone_id) REFERENCES public.installation_milestones(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_milestones
    ADD CONSTRAINT installation_milestones_installation_id_fkey FOREIGN KEY (installation_id) REFERENCES public.installations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_submissions
    ADD CONSTRAINT installation_submissions_milestone_id_fkey FOREIGN KEY (milestone_id) REFERENCES public.installation_milestones(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_submissions
    ADD CONSTRAINT installation_submissions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installation_submissions
    ADD CONSTRAINT installation_submissions_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installations
    ADD CONSTRAINT installations_accepted_revision_id_fkey FOREIGN KEY (accepted_revision_id) REFERENCES public.quotation_revisions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.installations
    ADD CONSTRAINT installations_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.inverters
    ADD CONSTRAINT inverters_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.media_assets
    ADD CONSTRAINT media_assets_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.panels
    ADD CONSTRAINT panels_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.product_sources
    ADD CONSTRAINT product_sources_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_line_items
    ADD CONSTRAINT quotation_line_items_revision_id_fkey FOREIGN KEY (revision_id) REFERENCES public.quotation_revisions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_saved_estimate_id_fkey FOREIGN KEY (saved_estimate_id) REFERENCES public.saved_estimates(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotation_revisions
    ADD CONSTRAINT quotation_revisions_quotation_id_fkey FOREIGN KEY (quotation_id) REFERENCES public.quotations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES public.request_deliveries(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.request_deliveries
    ADD CONSTRAINT request_deliveries_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.request_deliveries
    ADD CONSTRAINT request_deliveries_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.quotation_requests(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.request_delivery_notes
    ADD CONSTRAINT request_delivery_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.request_delivery_notes
    ADD CONSTRAINT request_delivery_notes_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES public.request_deliveries(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.saved_estimates
    ADD CONSTRAINT saved_estimates_config_version_id_fkey FOREIGN KEY (config_version_id) REFERENCES public.estimator_config_versions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.saved_estimates
    ADD CONSTRAINT saved_estimates_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.site_visit_events
    ADD CONSTRAINT site_visit_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_events
    ADD CONSTRAINT site_visit_events_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_evidence
    ADD CONSTRAINT site_visit_evidence_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_evidence
    ADD CONSTRAINT site_visit_evidence_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_evidence
    ADD CONSTRAINT site_visit_evidence_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_helpers
    ADD CONSTRAINT site_visit_helpers_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_helpers
    ADD CONSTRAINT site_visit_helpers_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.site_visit_notes
    ADD CONSTRAINT site_visit_notes_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_notes
    ADD CONSTRAINT site_visit_notes_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visit_slots
    ADD CONSTRAINT site_visit_slots_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.site_visits(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT site_visits_installation_id_fkey FOREIGN KEY (installation_id) REFERENCES public.installations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT site_visits_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.site_visits
    ADD CONSTRAINT site_visits_support_case_id_fkey FOREIGN KEY (support_case_id) REFERENCES public.support_cases(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_assignments
    ADD CONSTRAINT support_case_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_assignments
    ADD CONSTRAINT support_case_assignments_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.support_cases(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_assignments
    ADD CONSTRAINT support_case_assignments_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_attachments
    ADD CONSTRAINT support_case_attachments_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.media_assets(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_attachments
    ADD CONSTRAINT support_case_attachments_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.support_cases(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_updates
    ADD CONSTRAINT support_case_updates_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_updates
    ADD CONSTRAINT support_case_updates_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.support_cases(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_case_updates
    ADD CONSTRAINT support_case_updates_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_installation_id_fkey FOREIGN KEY (installation_id) REFERENCES public.installations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_cases
    ADD CONSTRAINT support_cases_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.support_saved_replies
    ADD CONSTRAINT support_saved_replies_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.technician_leave
    ADD CONSTRAINT technician_leave_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.technician_leave
    ADD CONSTRAINT technician_leave_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.app_users(id);

ALTER TABLE ONLY public.technician_leave
    ADD CONSTRAINT technician_leave_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.app_users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.troubleshooting_references
    ADD CONSTRAINT troubleshooting_references_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.app_users(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.troubleshooting_references
    ADD CONSTRAINT troubleshooting_references_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;

