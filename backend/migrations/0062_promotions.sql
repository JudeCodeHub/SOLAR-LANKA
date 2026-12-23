-- Promotions: a company's own commercial claims (like a price), shown only on
-- its own profile page. No admin review, same as company-owned product
-- listings — goes live the instant it's created.
CREATE TABLE public.promotions (
    id uuid PRIMARY KEY,
    company_id uuid NOT NULL,
    title varchar(255) NOT NULL,
    description text,
    image_url text,
    starts_at timestamptz,
    ends_at timestamptz,
    is_archived boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_promotions_company FOREIGN KEY (company_id)
        REFERENCES public.companies(id) ON DELETE RESTRICT,
    CONSTRAINT ck_promotions_title CHECK (length(TRIM(BOTH FROM title)) > 0),
    CONSTRAINT ck_promotions_window CHECK (
        starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at
    )
);

CREATE INDEX ix_promotions_company_id ON public.promotions
    USING btree (company_id);
