-- Warranty and exclusions every new quotation of a company starts with.
CREATE TABLE company_quotation_defaults (
  company_id uuid PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  warranty_terms varchar(2000),
  exclusions varchar(2000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
