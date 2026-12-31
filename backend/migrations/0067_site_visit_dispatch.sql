-- Site visits: what the visit is for, how it ended, and who goes with the lead technician.
ALTER TABLE site_visits
  ADD COLUMN purpose varchar(16) NOT NULL DEFAULT 'survey',
  ADD COLUMN outcome varchar(24),
  ADD CONSTRAINT ck_site_visits_purpose
    CHECK (purpose IN ('survey', 'installation', 'inspection', 'repair')),
  ADD CONSTRAINT ck_site_visits_outcome
    CHECK (outcome IN ('completed', 'customer_unavailable', 'follow_up_needed'));

CREATE TABLE site_visit_helpers (
  visit_id uuid NOT NULL REFERENCES site_visits (id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES app_users (id) ON DELETE RESTRICT,
  PRIMARY KEY (visit_id, technician_id)
);
