-- Proof a technician sends for a step. It waits until office staff approve it,
-- which completes the step, or return it with a reason.
BEGIN;

CREATE TABLE installation_submissions (
  id uuid PRIMARY KEY,
  milestone_id uuid NOT NULL REFERENCES installation_milestones (id) ON DELETE RESTRICT,
  submitted_by uuid NOT NULL REFERENCES app_users (id) ON DELETE RESTRICT,
  note text,
  asset_ids jsonb NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'waiting',
  return_reason text,
  reviewed_by uuid REFERENCES app_users (id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_installation_submission_status CHECK (status IN ('waiting', 'approved', 'returned')),
  CONSTRAINT ck_installation_submission_assets CHECK (jsonb_array_length(asset_ids) BETWEEN 1 AND 6)
);

CREATE INDEX ix_installation_submissions_milestone_id ON installation_submissions (milestone_id);
CREATE UNIQUE INDEX uq_installation_submission_waiting ON installation_submissions (milestone_id) WHERE status = 'waiting';

COMMIT;
