-- Support: cases the office opens, repair visits linked to their case, and
-- each company's saved replies.
BEGIN;

ALTER TABLE support_cases
  ADD COLUMN opened_by uuid REFERENCES app_users(id) ON DELETE RESTRICT;

ALTER TABLE site_visits
  ADD COLUMN support_case_id uuid REFERENCES support_cases(id) ON DELETE RESTRICT;
CREATE INDEX ix_site_visits_support_case_id ON site_visits (support_case_id)
  WHERE support_case_id IS NOT NULL;

CREATE TABLE support_saved_replies (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title varchar(80) NOT NULL CHECK (length(trim(title)) > 0),
  body text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ix_support_saved_replies_company_id ON support_saved_replies (company_id);

-- The starting replies are added once, so a company that removes them all stays empty.
ALTER TABLE companies ADD COLUMN support_replies_added boolean NOT NULL DEFAULT false;

COMMIT;
