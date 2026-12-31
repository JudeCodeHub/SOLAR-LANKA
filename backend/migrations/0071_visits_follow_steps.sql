-- Visits are booked by the office for the current installation step only.
-- Customer requests, proposed times, "awaiting customer", "cannot attend",
-- "mark informed" and the job supervisor are gone.

BEGIN;

UPDATE site_visits SET status = 'cancelled'
  WHERE status IN ('requested', 'alternatives_offered');

ALTER TABLE site_visits DROP CONSTRAINT ck_site_visits_status;
ALTER TABLE site_visits ADD CONSTRAINT ck_site_visits_status
  CHECK (status IN ('confirmed', 'cancelled', 'completed'));

ALTER TABLE site_visits DROP CONSTRAINT ck_site_visits_purpose;
ALTER TABLE site_visits ADD CONSTRAINT ck_site_visits_purpose
  CHECK (purpose IN ('survey', 'delivery', 'installation', 'inspection',
                     'commissioning', 'handover', 'repair'));

ALTER TABLE site_visits
  ADD COLUMN includes_installation boolean NOT NULL DEFAULT false,
  DROP COLUMN cannot_attend_ids,
  DROP COLUMN awaiting_customer,
  DROP COLUMN customer_changed,
  DROP COLUMN customer_untold,
  DROP COLUMN untold_technician_ids;

ALTER TABLE installation_assignments DROP COLUMN is_supervisor;

ALTER TABLE installations
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancelled_by uuid REFERENCES app_users (id) ON DELETE RESTRICT;

COMMIT;
