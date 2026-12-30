-- Payment tracking: the advance a quotation asks for, and the money a company
-- records as received. No money moves through the system.

-- Added without a default so that already issued quotations are not changed;
-- the default applies to new revisions only.
ALTER TABLE public.quotation_revisions ADD COLUMN advance_percent numeric(5,2);
ALTER TABLE public.quotation_revisions ALTER COLUMN advance_percent SET DEFAULT 50;
ALTER TABLE public.quotation_revisions ADD CONSTRAINT ck_quotation_advance_percent
    CHECK (advance_percent >= 0 AND advance_percent <= 100);

CREATE TABLE public.quotation_payments (
    id uuid PRIMARY KEY,
    revision_id uuid NOT NULL,
    amount numeric(18,2) NOT NULL,
    paid_on date NOT NULL,
    method varchar(16) NOT NULL,
    reference varchar(100),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_quotation_payments_revision FOREIGN KEY (revision_id)
        REFERENCES public.quotation_revisions(id) ON DELETE RESTRICT,
    CONSTRAINT ck_quotation_payments_amount CHECK (amount > 0),
    CONSTRAINT ck_quotation_payments_method
        CHECK (method IN ('cash', 'bank_transfer', 'cheque'))
);

CREATE INDEX ix_quotation_payments_revision ON public.quotation_payments
    USING btree (revision_id);
