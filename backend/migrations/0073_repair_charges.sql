-- A repair is charged after the work.
ALTER TABLE site_visits
  ADD COLUMN charge numeric(18, 2),
  ADD CONSTRAINT ck_site_visits_charge CHECK (charge > 0);

-- One record of money received: each payment is for an installation or a repair.
ALTER TABLE quotation_payments
  ALTER COLUMN revision_id DROP NOT NULL,
  ADD COLUMN visit_id uuid,
  ADD CONSTRAINT fk_quotation_payments_visit
    FOREIGN KEY (visit_id) REFERENCES site_visits(id) ON DELETE RESTRICT,
  ADD CONSTRAINT ck_quotation_payments_bill
    CHECK (num_nonnulls(revision_id, visit_id) = 1);
CREATE INDEX ix_quotation_payments_visit ON quotation_payments (visit_id);
