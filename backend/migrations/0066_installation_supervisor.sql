-- One person of a job's crew can be its supervisor; only they send proof photographs.
BEGIN;

ALTER TABLE installation_assignments ADD COLUMN is_supervisor boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX uq_installation_supervisor ON installation_assignments (installation_id) WHERE is_supervisor;

COMMIT;
