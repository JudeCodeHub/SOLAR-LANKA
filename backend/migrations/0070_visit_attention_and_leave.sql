-- A booked visit that cannot go ahead, who still has to be told, and technician leave.
ALTER TABLE site_visits
  ADD COLUMN cannot_attend_ids jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN awaiting_customer boolean NOT NULL DEFAULT false,
  ADD COLUMN customer_changed boolean NOT NULL DEFAULT false,
  ADD COLUMN customer_untold boolean NOT NULL DEFAULT false,
  ADD COLUMN untold_technician_ids jsonb NOT NULL DEFAULT '[]';

CREATE TABLE technician_leave (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  created_by uuid NOT NULL REFERENCES app_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_technician_leave_order CHECK (ends_on >= starts_on)
);
CREATE INDEX ix_technician_leave_company ON technician_leave (company_id, ends_on);
